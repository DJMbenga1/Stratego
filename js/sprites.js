/* None of Us May Wake: pixel-art sprite registry and renderer.
 *
 * Art lives in data files (js/art-units.js, js/art-icons.js) that add entries to
 * FD.SpriteData. Each entry:
 *   name: { w, h, pal: { char: '#rrggbb', ... }, rows: ['....', ...], outline?: '#rrggbb' }
 *   '.' (or ' ') is transparent. Every other char must be in pal.
 *   outline: if set, every transparent pixel touching a filled pixel (4-neighbour)
 *   is painted this colour, giving a crisp silhouette. The sprite should leave
 *   a 1px transparent margin for it.
 *   Optional second animation frame: a separate entry named 'name@2'.
 *
 * Board floor and water tiles are generated here procedurally.
 * In the browser: FD.Sprites.url(name) -> PNG data URL at native size (scale with
 * CSS image-rendering: pixelated). Returns null for unknown names.
 */
(function (root) {
  'use strict';
  const FD = root.FD = root.FD || {};
  const DATA = FD.SpriteData = FD.SpriteData || {};

  // Master palette: art files should draw from these so everything sits together.
  const PALETTE = {
    void0: '#07060b', void1: '#110f18', void2: '#1b1826',
    shade0: '#2a2338', shade1: '#3d3150', shade2: '#5a4670',
    fog0: '#4a4f5c', fog1: '#6d7383', fog2: '#9aa0ad', fog3: '#c9ccd3',
    bone0: '#a08f6a', bone1: '#c9b994', bone2: '#e8dfc6',
    amber0: '#8a4a17', amber1: '#c8741f', amber2: '#f2a93b', amber3: '#ffd27a',
    blood0: '#4a1218', blood1: '#7a1f24', blood2: '#b0303a', blood3: '#e0525a',
    moss0: '#1f3b2c', moss1: '#2f5e3f', moss2: '#4f8a4f', moss3: '#8fc26a', moss4: '#c7e88a',
    deep0: '#0f2a33', deep1: '#17444f', deep2: '#2a6f78', deep3: '#5fb3b3',
    glow0: '#6b2a78', glow1: '#a83fa0', glow2: '#e07be0',
    skin0: '#9a6448', skin1: '#c98f6b', skin2: '#f0c8a0',
    wool0: '#2a1e17', wool1: '#3b2a20', wool2: '#5c4030', wool3: '#85603f',
    steel0: '#1e2b40', steel1: '#2b3d5c', steel2: '#4a6890', steel3: '#8fb0d0',
  };

  /* ---------- Procedural tiles ---------- */
  function rng(seed) {
    let s = seed % 2147483647; if (s <= 0) s += 2147483646;
    return () => (s = s * 16807 % 2147483647) / 2147483647;
  }
  function floorTile(seed) {
    const R = rng(seed), w = 16, h = 16;
    const cols = ['#1d1a27', '#221e2e', '#262234', '#2b2639'];
    const px = [];
    // Two or three flagstones separated by dark cracks, with moss and grit.
    const split = 5 + Math.floor(R() * 6), splitY = 4 + Math.floor(R() * 8);
    for (let y = 0; y < h; y++) {
      const row = [];
      for (let x = 0; x < w; x++) {
        let c = cols[Math.floor(R() * 2) + (((x + y) % 7 === 0) ? 1 : 0)];
        const stone = (y < splitY ? (x < split ? 0 : 1) : 2);
        if (stone === 1) c = cols[1 + Math.floor(R() * 2)];
        if (stone === 2) c = cols[Math.floor(R() * 3)];
        if ((y === splitY && R() < 0.9) || (y < splitY && x === split && R() < 0.9) || y === 15 || x === 15) c = '#12101a';
        if (y === 0 || x === 0) c = R() < 0.6 ? '#302a40' : c;
        if (R() < 0.035) c = '#3a3350';
        if (R() < 0.025) c = '#1f3b2c';
        row.push(c);
      }
      px.push(row);
    }
    // A moss patch in a corner sometimes.
    if (R() < 0.45) {
      const cx = R() < 0.5 ? 2 : 12, cy = R() < 0.5 ? 2 : 12;
      for (let i = 0; i < 9; i++) {
        const x = Math.min(14, Math.max(1, cx + Math.floor(R() * 4) - 2)), y = Math.min(14, Math.max(1, cy + Math.floor(R() * 4) - 2));
        px[y][x] = R() < 0.5 ? '#2f5e3f' : '#1f3b2c';
      }
    }
    return { w, h, px };
  }
  function waterTile(frame) {
    const R = rng(97 + frame * 13), w = 16, h = 16, px = [];
    for (let y = 0; y < h; y++) {
      const row = [];
      for (let x = 0; x < w; x++) {
        let c = (x + y * 3) % 11 === 0 ? '#0f2a33' : '#0a1a22';
        const wave = (y + frame * 2) % 6 === 0 && ((x + y + frame * 3) % 8) < 3;
        if (wave) c = '#2a6f78';
        if (R() < 0.02) c = '#17444f';
        row.push(c);
      }
      px.push(row);
    }
    return { w, h, px };
  }

  /* ---------- Rendering ---------- */
  const cache = {};
  const hasDOM = typeof document !== 'undefined' && document.createElement;

  function toPixels(def) {
    const w = def.w, h = def.h, px = [];
    for (let y = 0; y < h; y++) {
      const row = def.rows[y] || '';
      const out = [];
      for (let x = 0; x < w; x++) {
        const ch = row[x];
        out.push(!ch || ch === '.' || ch === ' ' ? null : (def.pal[ch] || PALETTE[def.pal[ch]] || '#ff00ff'));
      }
      px.push(out);
    }
    if (def.outline) {
      const o = [];
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        if (px[y][x]) continue;
        const n = (yy, xx) => yy >= 0 && yy < h && xx >= 0 && xx < w && px[yy][xx] && px[yy][xx] !== def.outline;
        if (n(y - 1, x) || n(y + 1, x) || n(y, x - 1) || n(y, x + 1)) o.push([y, x]);
      }
      for (const [y, x] of o) px[y][x] = def.outline;
    }
    return { w, h, px, outline: def.outline || null };
  }

  /* A look (docs/SKINS.md): 'name~look' is the sprite 'name' painted by the look's painter (FD.LOOKS, js/skins.js), and
   * 'name~look@2' its second frame (the sprite's own second frame where it has one, else the first, painted as frame
   * 1: a look may move where its sprite stands still). */
  const LOOK = /^(.+?)~([A-Za-z0-9]+)(@2)?$/;
  function looked(name) {
    const m = LOOK.exec(name), L = m && FD.LOOKS && FD.LOOKS[m[2]];
    if (!m || !L) return null;
    const frame = m[3] ? 1 : 0, own = frame && DATA[m[1] + '@2'] ? m[1] + '@2' : m[1];
    const base = DATA[own] ? toPixels(DATA[own]) : null;
    return base ? L.paint(base, frame, m[1]) : null;
  }
  function resolve(name) {
    if (name.indexOf('~') > 0) return looked(name);
    if (/^t_floor_\d+$/.test(name)) return floorTile(+name.split('_')[2] * 7919 + 11);
    if (name === 't_water') return waterTile(0);
    if (name === 't_water@2') return waterTile(1);
    const def = DATA[name];
    return def ? toPixels(def) : null;
  }

  function canvas(name) {
    if (!hasDOM) return null;
    if (cache[name] !== undefined) return cache[name] && cache[name].canvas;
    const img = resolve(name);
    if (!img) { cache[name] = null; return null; }
    const c = document.createElement('canvas');
    c.width = img.w; c.height = img.h;
    const ctx = c.getContext('2d');
    for (let y = 0; y < img.h; y++) for (let x = 0; x < img.w; x++) {
      if (!img.px[y][x]) continue;
      ctx.fillStyle = img.px[y][x];
      ctx.fillRect(x, y, 1, 1);
    }
    cache[name] = { canvas: c, url: null };
    return c;
  }

  function url(name) {
    if (!hasDOM) return null;
    canvas(name);
    const e = cache[name];
    if (!e) return null;
    if (!e.url) e.url = e.canvas.toDataURL('image/png');
    return e.url;
  }

  function has(name) {
    const m = name.indexOf('~') > 0 && LOOK.exec(name);
    if (m) { const L = FD.LOOKS && FD.LOOKS[m[2]]; return !!(L && DATA[m[1]] && (!m[3] || DATA[m[1] + '@2'] || L.moves)); }
    return /^t_/.test(name) || !!DATA[name];
  }
  function size(name) { const d = DATA[name]; return d ? [d.w, d.h] : [16, 16]; }
  function names() { return Object.keys(DATA); }

  FD.Sprites = { PALETTE, canvas, url, has, size, names, resolve };
  if (typeof module === 'object' && module.exports) module.exports = FD.Sprites;
})(typeof self !== 'undefined' ? self : this);
