/* None of Us May Wake: the interface's pixel art ("the skin"). See docs/ART_DIRECTION.md.
 *
 * Every frame, button, token, marker and texture of the interface is drawn here, pixel by pixel, at one
 * logical pixel = U (2) CSS pixels, and handed to the stylesheet as CSS custom properties:
 *   --sk-<name>      a complete border-image value (nine-slice: url, slices, fill, widths, repeat)
 *   --sk-<name>-bw   the matching border-width
 *   --sk-<name>      for plain images: url(...) and --sk-<name>-size its size at U
 * Light comes from the top left, always. Frames are built from bevel profiles (a list of colours from the
 * outside in, per side); ornaments from silhouettes that shade() lights automatically, so every asset obeys
 * the same light. Icons go into FD.SpriteData like the rest of the art.
 */
(function (root) {
  'use strict';
  const FD = root.FD = root.FD || {};
  const U = 2;
  const hasDOM = typeof document !== 'undefined' && !!document.createElement;

  /* ---------- Materials: outline, dark, mid, light, highlight ---------- */
  const M = {
    oak: { o: '#08060a', d: '#1f1410', m: '#33211a', l: '#4a3124', h: '#664632' },
    brass: { o: '#140c06', d: '#5c3f16', m: '#946b2a', l: '#c89c48', h: '#f0d98c' },
    violet: { o: '#0d0610', d: '#3e1c4a', m: '#6b2f78', l: '#a04fae', h: '#e0a0e8' },
    slate: { o: '#07060b', d: '#16141d', m: '#24212e', l: '#353042', h: '#4b4559' },
    iron: { o: '#07060b', d: '#1c1826', m: '#2c2739', l: '#433b52', h: '#655b75' },
    paper: { o: '#2a1f17', d: '#9c8a64', m: '#cfc19b', l: '#e2d6b4', h: '#efe6cc' },
    bone: { o: '#1a1410', d: '#8c7b58', m: '#c9b994', l: '#e2d6b4', h: '#f6efd9' },
    blood: { o: '#1a0508', d: '#5a1218', m: '#8f1f27', l: '#c23a40', h: '#ef7b72' },
    moss: { o: '#0a1a10', d: '#1f3b2c', m: '#2f5e3f', l: '#4f8a4f', h: '#8fc26a' },
    amber: { o: '#2a1404', d: '#8a4a17', m: '#c8741f', l: '#f2a93b', h: '#ffd27a' },
    chalk: { o: '#07060b', d: '#857b6c', m: '#c2b597', l: '#e2d6b4', h: '#f6efd9' },
  };
  const VEL = { base: '#14111b', twill: '#17131f', shade: '#0d0a12', lit: '#1e1929' };

  /* ---------- A pixel grid ---------- */
  const grid = (w, h) => ({ w, h, px: new Array(w * h).fill(null) });
  const get = (g, x, y) => (x < 0 || y < 0 || x >= g.w || y >= g.h) ? null : g.px[y * g.w + x];
  const put = (g, x, y, c) => { if (x >= 0 && y >= 0 && x < g.w && y < g.h) g.px[y * g.w + x] = c; };
  function hash(a, b, c) {
    let h = Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263) + Math.imul((c | 0) + 7, 1442695041);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }
  const mod = (a, n) => ((a % n) + n) % n;

  /* shade(): stamp a silhouette, lit from the top left.
   * rows: strings; '.' is empty. mats: char -> material (shaded) or '#rrggbb' (literal).
   * A material pixel is highlight on a top edge, light on a left edge, dark on a bottom or right edge, mid inside.
   * '*' pixels are rivets (a 2x2 dome of the rivet material, lit on its own). '+' is incised: the groove is the
   * material's outline colour and the lip below and right of it catches the light. Empty pixels beside a
   * shaded pixel get its outline unless opts.outline is false. flipX / flipY mirror the shape before lighting. */
  function shade(g, rows, mats, ox, oy, opts) {
    opts = opts || {};
    const h = rows.length, w = rows[0].length;
    const ch = (x, y) => {
      if (x < 0 || y < 0 || x >= w || y >= h) return '.';
      return rows[opts.flipY ? h - 1 - y : y][opts.flipX ? w - 1 - x : x] || '.';
    };
    const full = (x, y) => ch(x, y) !== '.';
    const base = opts.base || mats[Object.keys(mats).find(k => typeof mats[k] === 'object')];
    const riv = opts.rivet || base;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const c = ch(x, y);
      if (c === '.') {
        if (opts.outline === false) continue;
        for (const [dx, dy] of [[0, -1], [-1, 0], [1, 0], [0, 1]]) {
          const n = ch(x + dx, y + dy), m = n === '*' || n === '+' ? base : mats[n];
          if (n !== '.' && m && typeof m === 'object') { put(g, ox + x, oy + y, m.o); break; }
        }
        continue;
      }
      if (c === '*') {
        const r = (xx, yy) => ch(xx, yy) === '*';
        put(g, ox + x, oy + y, !r(x, y - 1) && !r(x - 1, y) ? riv.h : !r(x + 1, y) && !r(x, y + 1) ? riv.o : !r(x, y - 1) ? riv.l : riv.d);
        continue;
      }
      if (c === '+') { put(g, ox + x, oy + y, base.o); continue; }
      const m = mats[c];
      if (!m) continue;
      if (typeof m === 'string') { put(g, ox + x, oy + y, m); continue; }
      const up = full(x, y - 1), left = full(x - 1, y), down = full(x, y + 1), right = full(x + 1, y);
      let col = !up ? m.h : !left ? m.l : (!down || !right) ? m.d : m.m;
      if (up && left && (ch(x, y - 1) === '+' || ch(x - 1, y) === '+')) col = m.h;   // the lit lip of a groove
      if (up && left && ch(x, y - 1) === '*') col = m.d;                              // a rivet's shadow
      put(g, ox + x, oy + y, col);
    }
    return g;
  }

  /* frame(): a nine-slice frame from bevel profiles. Slices t r b l, an edge tile of e pixels between the
   * corners, profiles per side (outside in; an entry is a colour, null, or fn(along, depth, x, y)), a fill
   * (colour or fn(x, y) over an e-pixel tile), a hard shadow of `shadow` pixels down and right, and post(g). */
  function frame(spec) {
    const { t, r, b, l } = spec, e = spec.e || 16, sh = spec.shadow || 0;
    const W = l + e + r, H = t + e + b, g = grid(W + sh, H + sh), P = spec.p;
    const PRI = { bottom: 0, right: 1, top: 2, left: 3 };
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const c = [];
      if (y < t) c.push(['top', y]);
      if (H - 1 - y < b) c.push(['bottom', H - 1 - y]);
      if (x < l) c.push(['left', x]);
      if (W - 1 - x < r) c.push(['right', W - 1 - x]);
      if (!c.length) {
        const f = spec.fill;
        put(g, x, y, typeof f === 'function' ? f(mod(x - l, e), mod(y - t, e), x, y) : f === undefined ? null : f);
        continue;
      }
      c.sort((p, q) => p[1] - q[1] || PRI[p[0]] - PRI[q[0]]);
      const [side, d] = c[0], prof = P[side];
      const v = prof[d];
      const along = side === 'top' || side === 'bottom' ? mod(x - l, e) : mod(y - t, e);
      put(g, x, y, typeof v === 'function' ? v(along, d, x, y) : v === undefined ? null : v);
    }
    if (sh) dropShadow(g, sh);
    if (spec.post) spec.post(g, W, H);
    return { g, slice: [t, r + sh, b + sh, l], fill: spec.fill !== undefined && !spec.nofill };
  }
  function dropShadow(g, n, col) {
    const src = g.px.slice(), at = (x, y) => (x < 0 || y < 0 || x >= g.w || y >= g.h) ? null : src[y * g.w + x];
    for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) {
      if (at(x, y)) continue;
      for (let k = 1; k <= n; k++) if (at(x - k, y - k) && !/^rgba/.test(at(x - k, y - k))) { put(g, x, y, col || 'rgba(4,3,8,.55)'); break; }
    }
  }
  // Cut a corner off at 45 degrees (n pixels) and outline the cut.
  function notch(g, n, corners, oc, W, H) {
    W = W || g.w; H = H || g.h;
    for (const k of corners) for (let i = 0; i < n; i++) for (let j = 0; j < n - i; j++) {
      const x = k[0] ? W - 1 - j : j, y = k[1] ? H - 1 - i : i;
      put(g, x, y, null);
      if (j === n - i - 1 && oc) put(g, k[0] ? x - 1 : x + 1, y, oc);
    }
  }

  /* ---------- Textures ---------- */
  const twill = (x, y) => mod(x + y, 4) === 0 ? VEL.twill : (mod(x - y, 8) === 0 && hash(x, y) < 0.5) ? '#120f18' : VEL.base;
  // Oak grain: long streaks along the board, broken at random, the same every 16 pixels.
  const grain = (m, dark, seed) => (a, d) => hash(d + seed, Math.floor(mod(a + d * 5, 16) / (3 + (d % 3)))) < 0.32 ? dark : m;
  // Paper: a few short fibres along the grain, not noise.
  const paperFill = (x, y) => {
    const f = hash(Math.floor(x / 3), y, 3);
    if (f < 0.045 && x % 3 !== 2) return '#c4b58e';
    return hash(x, y, 4) > 0.993 ? '#ddd2b0' : M.paper.m;
  };

  /* ---------- The assets ---------- */
  const A = {};   // name -> { g, slice, fill } (frames) or { g } (images)

  // The party's panel: oak, a groove, a recessed velvet interior; brass caps on the corners.
  function capTL(mat) {
    return {
      rows: [
        'BBBBBBBB.',
        'BBBBBBBB.',
        'BB**BBB..',
        'BB**BB...',
        'BBBBB....',
        'BBBB.....',
        'BBB......',
        'BB.......',
        '.........',
      ], mats: { B: mat }, rivet: mat,
    };
  }
  function stampCorners(g, cap, W, H, inset) {
    const w = cap.rows[0].length, h = cap.rows.length, i = inset || 0;
    shade(g, cap.rows, cap.mats, i, i, { rivet: cap.rivet });
    shade(g, cap.rows, cap.mats, W - w - i, i, { flipX: true, rivet: cap.rivet });
    shade(g, cap.rows, cap.mats, i, H - h - i, { flipY: true, rivet: cap.rivet });
    shade(g, cap.rows, cap.mats, W - w - i, H - h - i, { flipX: true, flipY: true, rivet: cap.rivet });
  }
  function panel(capMat, wood) {
    const o = wood || M.oak;
    const lit = [o.o, o.h, o.l, grain(o.m, o.d, 1), grain(o.m, o.d, 2), o.d, '#050306', VEL.shade];
    const dark = [o.o, '#170e0b', grain(o.m, o.d, 3), grain(o.m, o.d, 4), o.l, '#5a3d2c', '#050306', VEL.lit];
    return frame({
      t: 8, r: 8, b: 8, l: 8, e: 16, shadow: 2, fill: twill,
      p: { top: lit, left: lit, bottom: dark, right: dark },
      post: (g, W, H) => stampCorners(g, capTL(capMat), W, H),
    });
  }
  A.panel = panel(M.brass);
  A['panel-foe'] = panel(M.violet);
  // A plain oak panel without fittings, for the many small boxes.
  A.plank = frame({
    t: 6, r: 6, b: 6, l: 6, e: 16, shadow: 1, fill: twill,
    p: {
      top: [M.oak.o, M.oak.h, grain(M.oak.l, M.oak.m, 5), M.oak.d, '#050306', VEL.shade],
      left: [M.oak.o, M.oak.l, grain(M.oak.m, M.oak.d, 6), M.oak.d, '#050306', VEL.shade],
      bottom: [M.oak.o, '#170e0b', grain(M.oak.m, M.oak.d, 7), M.oak.l, '#050306', VEL.lit],
      right: [M.oak.o, '#170e0b', grain(M.oak.m, M.oak.d, 8), M.oak.l, '#050306', VEL.lit],
    },
    post: g => notch(g, 2, [[0, 0], [1, 0], [0, 1], [1, 1]], null, g.w - 1, g.h - 1),
  });

  // A thin oak rail for the bars across the screen (the HUD, the fight's bar): less wood, more room for the board.
  A.rail = frame({
    t: 4, r: 4, b: 4, l: 4, e: 16, shadow: 1, fill: twill,
    p: {
      top: [M.oak.o, M.oak.h, grain(M.oak.l, M.oak.m, 12), '#050306'],
      left: [M.oak.o, M.oak.l, grain(M.oak.m, M.oak.d, 13), '#050306'],
      bottom: [M.oak.o, '#170e0b', grain(M.oak.m, M.oak.d, 14), '#050306'],
      right: [M.oak.o, '#170e0b', grain(M.oak.m, M.oak.d, 15), '#050306'],
    },
    post: (g, W, H) => {
      // Small brass studs at the corners.
      for (const [x, y] of [[1, 1], [W - 3, 1], [1, H - 3], [W - 3, H - 3]]) { put(g, x, y, M.brass.h); put(g, x + 1, y, M.brass.l); put(g, x, y + 1, M.brass.l); put(g, x + 1, y + 1, M.brass.d); }
    },
  });
  // A thin slip of old paper (the coach's note).
  A.slip = frame({
    t: 3, r: 3, b: 3, l: 3, e: 16, shadow: 1,
    fill: (x, y) => { const f = hash(Math.floor(x / 3), y, 9); return f < 0.05 && x % 3 !== 2 ? '#ad9a6e' : '#bba979'; },
    p: {
      top: [M.paper.o, '#d9cca6', '#c7b78c'], left: [M.paper.o, '#d9cca6', '#c7b78c'],
      bottom: [M.paper.o, '#7c6a48', '#a08e66'], right: [M.paper.o, '#7c6a48', '#a08e66'],
    },
  });
  // A catalogue card: bone paper, a thin dark edge, a dog-ear at the top right.
  A.paper = frame({
    t: 5, r: 5, b: 5, l: 5, e: 16, shadow: 2, fill: paperFill,
    p: {
      top: [M.paper.o, M.paper.h, M.paper.l, M.paper.m, M.paper.m],
      left: [M.paper.o, M.paper.h, M.paper.l, M.paper.m, M.paper.m],
      bottom: [M.paper.o, M.paper.d, '#bfb18b', M.paper.m, M.paper.m],
      right: [M.paper.o, M.paper.d, '#bfb18b', M.paper.m, M.paper.m],
    },
    post: (g, W) => {
      // The dog-ear: the corner folds down and left; its back shows darker.
      for (let y = 0; y < 5; y++) for (let x = W - 5; x < W; x++) {
        const k = x - (W - 5), inCut = k > y;
        if (inCut) put(g, x, y, k === y + 1 ? M.paper.o : null);
        else put(g, x, y, k === y ? M.paper.o : (k === 0 || y === 4) ? M.paper.o : '#b4a47c');
      }
      put(g, W, 1, null); put(g, W, 2, null); put(g, W, 3, null); put(g, W + 1, 2, null); put(g, W + 1, 3, null);
    },
  });
  // Pressed ash and linen, edged with the worn violet enamel of the forbidden archive.
  A['ash-paper'] = frame({
    t: 6, r: 6, b: 6, l: 6, e: 32, shadow: 2,
    fill(x, y) {
      const fibre = hash(Math.floor((x + y) % 32 / 4), y, 19);
      if (fibre < .045 && x % 4 !== 3) return '#baaaa7';
      if (hash(x, y, 23) > .91) return '#d7c9bd';
      if (hash(x, y, 17) < .08) return '#c6b6ae';
      return '#cfc0b6';
    },
    p: {
      top: ['#160d19', '#a879a0', '#694160', '#3a233b', '#9f857f', '#dfd0bb'],
      left: ['#160d19', '#926487', '#63385a', '#3a233b', '#9f857f', '#dfd0bb'],
      bottom: ['#160d19', '#583653', '#42253b', '#271628', '#7d676c', '#bca99c'],
      right: ['#160d19', '#583653', '#42253b', '#271628', '#7d676c', '#bca99c'],
    },
    post(g, w, h) {
      for (const [x, y] of [[1, 1], [w - 5, 1], [1, h - 5], [w - 5, h - 5]]) {
        shade(g, ['.BB.', 'B**B', 'B**B', '.BB.'], { B: M.brass }, x, y, { rivet: M.brass });
      }
    },
  });
  /* Offer cards by rarity (uncommon, rare, legendary): the same paper inside a band of the rarity's colour, lit from
   * the top left. The legendary has a second, brighter band, and the card steps between the two. */
  // The whole card takes the colour: its paper is tinted (pt: base, fibre, fleck), light enough for dark ink.
  const tintFill = pt => (x, y) => {
    const f = hash(Math.floor(x / 3), y, 3);
    if (f < 0.045 && x % 3 !== 2) return pt[1];
    return hash(x, y, 4) > 0.993 ? pt[2] : pt[0];
  };
  const rareCard = (m, pt, lit) => frame({
    t: 5, r: 5, b: 5, l: 5, e: 16, shadow: 2, fill: tintFill(pt),
    p: {
      top: [m.o, lit ? '#fff6d6' : m.h, m.h, m.l, pt[2]], left: [m.o, lit ? '#fff6d6' : m.h, m.h, m.l, pt[2]],
      bottom: [m.o, m.d, m.m, m.l, pt[0]], right: [m.o, m.d, m.m, m.l, pt[0]],
    },
  });
  /* Two things, two signs: the paper's colour says what the card is (blue a new piece, rose a relic, plain bone the
   * rest), the band round it says how rare (bone common, moss uncommon, violet rare, amber legendary). */
  const TINT = { piece: ['#bccadb', '#a6b6ca', '#d2dcea'], relic: ['#dcc2bc', '#c9a8a0', '#ecd8d2'], plain: [M.paper.m, '#c4b58e', '#ddd2b0'] };
  const BAND = { common: M.bone, uncommon: M.moss, rare: M.violet, legendary: M.amber };
  for (const [k, pt] of Object.entries(TINT)) for (const [r, m] of Object.entries(BAND)) {
    if (k === 'plain' && r === 'common') continue;   // that is the ordinary catalogue card
    A[`card-${k}-${r}`] = rareCard(m, pt);
    if (r === 'legendary') A[`card-${k}-${r}-lit`] = rareCard(m, pt, true);
  }
  // A darker card (the coach's note, a sealed page): the same paper, aged.
  A['paper-old'] = frame({
    t: 5, r: 5, b: 5, l: 5, e: 16, shadow: 2,
    fill: (x, y) => { const v = hash(x, y, 9); return v < 0.05 ? '#a8966c' : v > 0.98 ? '#cdbf98' : '#bba979'; },
    p: {
      top: [M.paper.o, '#d9cca6', '#c7b78c', '#bba979', '#bba979'],
      left: [M.paper.o, '#d9cca6', '#c7b78c', '#bba979', '#bba979'],
      bottom: [M.paper.o, '#7c6a48', '#a08e66', '#bba979', '#bba979'],
      right: [M.paper.o, '#7c6a48', '#a08e66', '#bba979', '#bba979'],
    },
  });

  // The board's housing: carved slate blocks with seams, a groove where the floor sits, corner stones with an eye.
  const seam = (m, d) => (a, dep) => (a === 0 && dep >= 1 && dep <= 6) ? d : (a === 1 && dep >= 1 && dep <= 6) ? M.slate.h : m;
  const S = M.slate;
  A.stone = frame({
    t: 10, r: 10, b: 10, l: 10, e: 16, shadow: 2, fill: '#0b0a10',
    p: {
      top: [S.o, S.h, seam(S.l, S.o), seam(S.m, S.o), seam(S.m, S.o), seam(S.m, S.o), seam(S.m, S.o), S.d, '#050408', '#09080d'],
      left: [S.o, S.l, seam(S.l, S.o), seam(S.m, S.o), seam(S.m, S.o), seam(S.m, S.o), seam(S.m, S.o), S.d, '#050408', '#09080d'],
      bottom: [S.o, '#0f0d15', seam(S.d, S.o), seam(S.m, S.o), seam(S.m, S.o), seam(S.m, S.o), seam(S.m, S.o), S.l, '#050408', '#14121b'],
      right: [S.o, '#0f0d15', seam(S.d, S.o), seam(S.m, S.o), seam(S.m, S.o), seam(S.m, S.o), seam(S.m, S.o), S.l, '#050408', '#14121b'],
    },
    post: (g, W, H) => {
      const stone = [
        '.SSSSSSSS.',
        'SSSSSSSSSS',
        'SSS+++SSSS',
        'SS+SSS+SSS',
        'S+SS++S+SS',
        'SS+SSS+SSS',
        'SSS+++SSSS',
        'SSSSSSSSSS',
        '.SSSSSSSS.',
      ];
      const ms = { S: { o: S.o, d: S.d, m: S.l, l: S.h, h: '#5f5870' } };
      for (const [fx, fy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
        const ox = fx ? W - 11 : 1, oy = fy ? H - 10 : 1;
        shade(g, stone, ms, ox, oy, { base: ms.S });
      }
    },
  });

  // An inset well (the report, counters): its top-left inner edge in shadow, its lower lip lit.
  A.inset = frame({
    t: 3, r: 3, b: 3, l: 3, e: 8, fill: '#0b0910',
    p: {
      top: ['#2b2438', '#050408', '#08070c'], left: ['#2b2438', '#050408', '#08070c'],
      bottom: ['#3d3150', '#050408', '#110e17'], right: ['#3d3150', '#050408', '#110e17'],
    },
  });

  // Buttons: a raised plate with a 2-pixel thickness below; hover brightens the face; pressed loses the
  // thickness (the button also drops 2 pixels in CSS, so the face sinks into it).
  function plate(m, state) {
    const T = m === M.brass ? '#3a270c' : m === M.violet ? '#25102c' : m === M.blood ? '#2e0a0e' : '#100e17';
    const hov = state === 'hover', down = state === 'down';
    const face = hov ? m.l : m.m, line = hov ? m.m : m.d, lip = hov ? m.h : m.l;
    // An engraved border runs round the face, one pixel in: dark on the groove, lit on the lip inside it.
    const p = {
      top: down ? [m.o, m.d, face, line, lip, face] : [m.o, m.h, face, line, lip, face],
      left: [m.o, down ? m.m : (hov ? m.h : m.l), line, lip],
      right: [m.o, m.d, face, line],
      bottom: down ? [null, null, m.o, face, line, face] : [m.o, T, T, m.d, line, face],
    };
    return frame({ t: 6, r: 4, b: 6, l: 4, e: 8, fill: face, p, post: g => { notch(g, 1, [[0, 0], [1, 0]], null, g.w, g.h); notch(g, 1, [[0, 1], [1, 1]], null, g.w, down ? g.h - 2 : g.h); } });
  }
  for (const [k, m] of [['brass', M.brass], ['iron', M.iron], ['violet', M.violet], ['blood', M.blood]]) {
    A['btn-' + k] = plate(m, 'up'); A['btn-' + k + '-hover'] = plate(m, 'hover'); A['btn-' + k + '-down'] = plate(m, 'down');
  }
  // A toggled mode: violet, held down, its rim lit.
  A['btn-on'] = frame({
    t: 6, r: 4, b: 6, l: 4, e: 8, fill: M.violet.l,
    p: {
      top: [M.violet.o, M.violet.h, M.violet.l, M.violet.m, M.violet.h, M.violet.l], left: [M.violet.o, M.violet.h, M.violet.m, M.violet.h],
      right: [M.violet.o, M.violet.h, M.violet.l, M.violet.m], bottom: [null, null, M.violet.o, M.violet.h, M.violet.m, M.violet.l],
    },
  });
  A['btn-off'] = frame({
    t: 6, r: 4, b: 6, l: 4, e: 8, fill: '#1b1823',
    p: {
      top: ['#0b0a10', '#14121a', '#1b1823', '#1b1823', '#1b1823', '#1b1823'], left: ['#0b0a10', '#24202e', '#1b1823', '#1b1823'],
      right: ['#0b0a10', '#14121a', '#1b1823', '#1b1823'], bottom: [null, null, '#0b0a10', '#14121a', '#1b1823', '#1b1823'],
    },
  });

  // A keycap for the hotkey hints.
  A.key = frame({
    t: 2, r: 2, b: 3, l: 2, e: 4, fill: M.bone.m,
    p: { top: [M.bone.o, M.bone.h], left: [M.bone.o, M.bone.l], right: [M.bone.o, M.bone.d], bottom: [M.bone.o, '#5c4f38', M.bone.d] },
    post: g => notch(g, 1, [[0, 0], [1, 0], [0, 1], [1, 1]]),
  });

  // Folder tabs on the HUD: the open one is brass and joins the rail; the others sit back in oak.
  function tab(m, on) {
    return frame({
      t: 3, r: 3, b: 2, l: 3, e: 8, fill: on ? m.m : m.m,
      p: {
        top: [m.o, m.h, m.l], left: [m.o, m.l, m.m], right: [m.o, m.d, m.m],
        bottom: on ? [m.m, m.m] : [m.o, m.d],
      },
      post: g => notch(g, 2, [[0, 0], [1, 0]], m.o),
    });
  }
  A.tab = tab(M.oak, false);
  A['tab-on'] = tab(M.brass, true);

  // Board tokens: a rimmed tile with a 2-pixel thickness, standing on the floor with its shadow.
  function token(rim, face, inner) {
    return frame({
      t: 4, r: 4, b: 6, l: 4, e: 8, shadow: 1, fill: face,
      p: {
        top: [rim.o, rim.h, rim.l, inner.s], left: [rim.o, rim.l, rim.m, inner.s],
        right: [rim.o, rim.d, rim.m, inner.l], bottom: [rim.o, '#0a0709', rim.o === M.slate.o ? '#100e16' : rim.d, rim.d, rim.m, inner.l],
      },
      post: g => notch(g, 2, [[0, 0], [1, 0], [0, 1], [1, 1]], rim.o, g.w - 1, g.h - 1),
    });
  }
  A['tok-you'] = token(M.brass, '#1e1510', { s: '#120c09', l: '#2c2018' });
  A['tok-foe'] = token(M.violet, '#170d1d', { s: '#0d0711', l: '#26152e' });
  A['tok-hidden'] = token(M.slate, '#0f0d15', { s: '#08070c', l: '#1b1824' });
  A['tok-unveiled'] = token({ o: '#0d0610', d: '#2a1832', m: '#3e2a48', l: '#55405f', h: '#6f5a78' }, '#120c16', { s: '#0a070d', l: '#1d1424' });
  // Small chips for the army columns.
  function chip(rim, face) {
    return frame({
      t: 2, r: 2, b: 3, l: 2, e: 8, shadow: 1, fill: face,
      p: { top: [rim.o, rim.h], left: [rim.o, rim.l], right: [rim.o, rim.d], bottom: [rim.o, rim.d === M.slate.d ? '#0c0b11' : '#0a0709', rim.d] },
      post: g => notch(g, 1, [[0, 0], [1, 0], [0, 1], [1, 1]], null, g.w - 1, g.h - 1),
    });
  }
  A['chip-you'] = chip(M.brass, '#1e1510');
  A['chip-foe'] = chip(M.violet, '#170d1d');
  A['chip-hidden'] = chip(M.slate, '#0b0a10');
  A['chip-dead'] = chip({ o: '#07060b', d: '#100e15', m: '#16141d', l: '#1d1a26', h: '#24212e' }, '#0d0b11');
  // Rank plaques: brass for yours, bone for theirs.
  function plaque(m) {
    return frame({
      t: 2, r: 2, b: 3, l: 2, e: 4, fill: m.m,
      p: { top: [m.o, m.h], left: [m.o, m.l], right: [m.o, m.d], bottom: [m.o, m.o, m.d] },
      post: g => notch(g, 1, [[0, 0], [1, 0], [0, 1], [1, 1]]),
    });
  }
  A['plq-you'] = plaque(M.brass);
  A['plq-foe'] = plaque({ o: '#1a0d1e', d: '#a07ca8', m: '#d8bedc', l: '#eddcf0', h: '#fbf2fc' });
  A['plq-dim'] = plaque(M.slate);
  // The count plaque (docs/STACKING.md 10): "x2" on a relic's icon or an ability's chip, in brass; the violet tag-eld
  // when the Twin Glass or the Copying Press raised it. Darker and tighter than a rank plaque, so it sits on an icon.
  A['plq-count'] = frame({
    t: 1, r: 1, b: 2, l: 1, e: 3, fill: M.brass.d,
    p: { top: [M.brass.l], left: [M.brass.m], right: [M.brass.o], bottom: [M.brass.o, M.brass.o] },
  });
  A['plq-count-eld'] = frame({
    t: 1, r: 1, b: 2, l: 1, e: 3, fill: M.violet.m,
    p: { top: [M.violet.h], left: [M.violet.l], right: [M.violet.o], bottom: [M.violet.o, M.violet.o] },
  });
  // Small tags (odds, labels).
  for (const [k, m] of [['good', M.moss], ['warn', M.amber], ['bad', M.blood], ['eld', M.violet], ['bone', M.bone], ['iron', M.iron], ['brass', M.brass]]) A['tag-' + k] = plaque(m);

  // Selection brackets: four corners and nothing between (no fill). They breathe in CSS.
  function brackets(m) {
    const n = 6, e = 4, W = n * 2 + e, g = grid(W, W);
    const arm = [];
    for (let y = 0; y < n; y++) { let s = ''; for (let x = 0; x < n; x++) s += (x >= 1 && x <= 2 && y >= 1 && y <= 5) || (y >= 1 && y <= 2 && x >= 1 && x <= 5) ? 'B' : '.'; arm.push(s); }
    const ms = { B: m };
    shade(g, arm, ms, 0, 0);
    shade(g, arm, ms, W - n, 0, { flipX: true });
    shade(g, arm, ms, 0, W - n, { flipY: true });
    shade(g, arm, ms, W - n, W - n, { flipX: true, flipY: true });
    return { g, slice: [n, n, n, n], fill: false };
  }
  A['brk-sel'] = brackets(M.amber);
  A['brk-atk'] = brackets(M.blood);
  A['brk-alt'] = brackets(M.violet);
  A['brk-cur'] = brackets(M.chalk);
  // Interaction (Deduction help on): the brackets on a horror your chosen piece may attack, by how the attack stands on
  // your odds: favourable in moss, uncertain in amber, dangerous in the attack's own blood (brk-atk).
  A['brk-good'] = brackets(M.moss);
  A['brk-warn'] = brackets(M.amber);
  // Presentation pace (js/ui.js): the square a rule acted on lights for a moment, a brass ring all round with a
  // brighter stud at each corner; a rare moment (a master's fall, a supported attack over a higher rank, a probe that
  // decided the fight) rings it twice, violet outside and brass within. No fill: the piece shows through.
  function ring(bands) {
    const n = 6, e = 4, W = n * 2 + e, g = grid(W, W), rows = [], mats = {};
    bands.forEach((m, i) => { mats['abcd'[i]] = m; });
    for (let y = 0; y < W; y++) {
      let s = '';
      for (let x = 0; x < W; x++) {
        const o = Math.min(x, y, W - 1 - x, W - 1 - y) - 1, b = Math.floor(o / 2);
        s += o >= 0 && b < bands.length ? 'abcd'[b] : '.';
      }
      rows.push(s);
    }
    shade(g, rows, mats, 0, 0);
    // The corner studs catch the light.
    for (const [x, y] of [[1, 1], [W - 3, 1], [1, W - 3], [W - 3, W - 3]]) {
      put(g, x, y, bands[0].h); put(g, x + 1, y, bands[0].l); put(g, x, y + 1, bands[0].l); put(g, x + 1, y + 1, bands[0].m);
    }
    return { g, slice: [n, n, n, n], fill: false };
  }
  A['hl-rule'] = ring([M.brass]);
  A['hl-rare'] = ring([M.violet, M.brass]);
  // Gratification (js/ui.js): a combo of three or more of your rules in one turn rings its squares twice, amber
  // outside and brass within; at four and more the count's plaque turns amber (plq-combo).
  A['hl-combo'] = ring([M.amber, M.brass]);
  A['plq-combo'] = plaque(M.amber);
  /* Gratification: the short words beside a square ("Upset", "First blood"...) on a catalogue card: bone paper, a dark
   * edge, the card's red rule under its top edge, lit from the top left with a hard shadow. Brass-rimmed for the rare
   * ones (a master felled, a flawless win). */
  A['grat-card'] = frame({
    t: 3, r: 2, b: 3, l: 2, e: 4, shadow: 1, fill: M.paper.l,
    p: {
      top: [M.paper.o, M.paper.h, M.blood.l], left: [M.paper.o, M.paper.h],
      bottom: [M.paper.o, M.paper.d, '#bfb18b'], right: [M.paper.o, M.paper.d],
    },
  });
  A['grat-card-brass'] = frame({
    t: 4, r: 3, b: 4, l: 3, e: 4, shadow: 1, fill: M.paper.l,
    p: {
      top: [M.brass.o, M.brass.h, M.brass.l, M.blood.l], left: [M.brass.o, M.brass.h, M.brass.m],
      bottom: [M.brass.o, M.brass.o, M.brass.d, '#bfb18b'], right: [M.brass.o, M.brass.d, M.brass.m],
    },
  });

  // Sanity: a glass tube between brass caps.
  A.tube = frame({
    t: 2, r: 4, b: 2, l: 4, e: 8, fill: '#0b0910',
    p: {
      top: ['#0a0810', '#3d3852'], bottom: ['#0a0810', '#1d1a28'],
      left: [M.brass.o, M.brass.h, M.brass.l, M.brass.d], right: [M.brass.o, M.brass.l, M.brass.m, M.brass.d],
    },
  });

  // Shelves for the army columns: a plank the chips stand on (a 3-slice, horizontal).
  A.shelf = frame({
    t: 0, r: 3, b: 4, l: 3, e: 16, fill: null,
    p: {
      top: [], bottom: [M.oak.o, '#170e0b', grain(M.oak.m, M.oak.d, 11), M.oak.h],
      left: [M.oak.o, M.oak.d, M.oak.d], right: [M.oak.o, M.oak.d, M.oak.d],
    },
    nofill: true,
    post: (g, W, H) => { for (let y = 0; y < H - 4; y++) for (let x = 0; x < W; x++) put(g, x, y, null); },
  });

  // The latest event's line: a narrow ribbon of paper is too bright; a velvet slot with a lit lip instead.
  A.slot = frame({
    t: 2, r: 2, b: 2, l: 2, e: 8, fill: '#100d16',
    p: { top: ['#07060b', '#0a0810'], left: ['#07060b', '#0a0810'], bottom: ['#2a2338', '#15111c'], right: ['#2a2338', '#15111c'] },
  });
  /* The turn (owner, 7 Dec 2026): whose turn it is and its two actions. The banner at the head of the board and the
   * turn plate's name: a bevelled plate with notched corners, brass for yours, violet for theirs. An action still to
   * take: the report's dark slot with a rim in the side's colour (turn-slot-*). An action taken: a filled tag (tag-brass
   * yours, tag-eld theirs). */
  function turnBanner(m) {
    return frame({
      t: 3, r: 3, b: 4, l: 3, e: 8, shadow: 1, fill: m.m,
      p: { top: [m.o, m.h, m.l], left: [m.o, m.h, m.l], right: [m.o, m.d, m.m], bottom: [m.o, m.o, m.d, m.m] },
      post: g => notch(g, 2, [[0, 0], [1, 0], [0, 1], [1, 1]], m.o, g.w - 1, g.h - 1),
    });
  }
  A['turn-you'] = turnBanner(M.brass);
  A['turn-foe'] = turnBanner(M.violet);
  const turnSlot = m => frame({
    t: 2, r: 2, b: 2, l: 2, e: 8, fill: '#100d16',
    p: { top: [m.m, '#0a0810'], left: [m.m, '#0a0810'], bottom: [m.d, '#15111c'], right: [m.d, '#15111c'] },
    post: g => notch(g, 1, [[0, 0], [1, 0], [0, 1], [1, 1]]),
  });
  A['turn-slot-you'] = turnSlot(M.brass);
  A['turn-slot-foe'] = turnSlot(M.violet);
  /* Significance (owner, 7 Dec 2026; js/ui.js, "Significance"). An ability's name as it acts, over the soldier: the
   * catalogue card (grat-card, grat-card-brass for a major one) for yours, a violet card for theirs, and violet outside
   * brass for a rare one. */
  A['float-foe'] = frame({
    t: 3, r: 2, b: 3, l: 2, e: 4, shadow: 1, fill: M.violet.d,
    p: { top: [M.violet.o, M.violet.l, M.violet.m], left: [M.violet.o, M.violet.l], bottom: [M.violet.o, M.violet.o, '#2c1236'], right: [M.violet.o, M.violet.m] },
  });
  A['float-rare'] = frame({
    t: 4, r: 3, b: 4, l: 3, e: 4, shadow: 1, fill: M.paper.l,
    p: {
      top: [M.violet.o, M.violet.l, M.brass.h, M.brass.l], left: [M.violet.o, M.violet.l, M.brass.l],
      bottom: [M.violet.o, M.violet.o, M.violet.m, M.brass.d], right: [M.violet.o, M.violet.m, M.brass.m],
    },
  });
  // How a clash went (ui.js clashWord): the turn's bevelled plate in the outcome's colour.
  A['word-good'] = turnBanner(M.moss);
  A['word-bad'] = turnBanner(M.blood);
  A['word-warn'] = turnBanner(M.amber);
  A['word-eld'] = turnBanner(M.violet);
  // An extra action given: the turn's bevelled plate, amber for yours and blood for theirs, so it is never read as a turn.
  A['extra-you'] = turnBanner(M.amber);
  A['extra-foe'] = turnBanner(M.blood);
  // The chain's count at five and more: a violet plaque (four is amber, plq-combo).
  A['plq-chain'] = plaque(M.violet);
  /* A feat (an assassination, a heroic defence, the fallen risen...): a title card over the board, a double rule round
   * a dark field, its corners cut. Brass for yours, violet for theirs. */
  function featPlaque(m, field) {
    return frame({
      t: 6, r: 6, b: 7, l: 6, e: 8, shadow: 1, fill: field,
      p: {
        top: [m.o, m.h, m.l, m.o, m.l, m.o], left: [m.o, m.h, m.l, m.o, m.l, m.o],
        right: [m.o, m.m, m.d, m.o, m.d, m.o], bottom: [m.o, m.o, m.m, m.d, m.o, m.d, m.o],
      },
      post: g => {
        notch(g, 3, [[0, 0], [1, 0], [0, 1], [1, 1]], m.o, g.w - 1, g.h - 1);
        // A stud inside each cut corner.
        for (const [x, y] of [[4, 4], [g.w - 6, 4], [4, g.h - 7], [g.w - 6, g.h - 7]]) put(g, x, y, m.h);
      },
    });
  }
  A['feat-you'] = featPlaque(M.brass, '#140e09');
  A['feat-foe'] = featPlaque(M.violet, '#130a17');

  /* ---------- Plain images ---------- */
  const I = {};
  // A separator: a brass rule, and an eye between two diamonds for its middle.
  I.rule = (() => { const g = grid(8, 5); for (let x = 0; x < 8; x++) { put(g, x, 1, M.brass.o); put(g, x, 2, x % 4 === 0 ? M.brass.h : M.brass.l); put(g, x, 3, M.brass.d); put(g, x, 4, 'rgba(4,3,8,.55)'); } return g; })();
  I.ornament = (() => {
    const g = grid(23, 9);
    shade(g, [
      '.....................',
      '..B......BBB......B..',
      '.BBB...BBEEEBB...BBB.',
      'BBBBB.BEEKKKEEB.BBBBB',
      '.BBB...BBEEEBB...BBB.',
      '..B......BBB......B..',
      '.....................',
    ], { B: M.brass, E: M.bone, K: '#2a0f30' }, 1, 1);
    put(g, 11, 4, M.violet.h);
    return g;
  })();
  // A move target: a brass lozenge on the floor.
  // The sanity pass (docs/SANITY.md 14.1). The tube's notches (the Lucid line and the quarter): a brass tick with a
  // lit cap. The lid open: a staring Eye's violet iris, laid over the Eye while a piece of yours stands beside it.
  I['tube-notch'] = (() => { const g = grid(3, 12); for (let y = 0; y < 12; y++) { put(g, 0, y, M.brass.o); put(g, 1, y, y < 2 || y > 9 ? M.brass.h : M.brass.l); put(g, 2, y, M.brass.d); } return g; })();
  I['tube-crack'] = (() => { const g = grid(5, 12); for (const [x, y] of [[2, 0], [2, 1], [1, 2], [1, 3], [2, 4], [3, 5], [3, 6], [2, 7], [1, 8], [2, 9], [2, 10], [3, 11]]) put(g, x, y, '#e6d2fa'); return g; })();
  // The rout's tick in your army column's head: a brass tick for each line passed (a quarter, half of your field fallen).
  I['rout-tick'] = (() => { const g = grid(3, 7); for (let y = 0; y < 7; y++) { put(g, 0, y, M.brass.o); put(g, 1, y, y < 2 ? M.brass.h : M.brass.l); put(g, 2, y, M.brass.d); } return g; })();
  I['lid-open'] = (() => { const g = grid(8, 8); shade(g, ['.VVVV.', 'VVVVVV', 'VVKKVV', 'VVKKVV', '.VVVV.'], { V: M.violet, K: { o: '#07060b', d: '#07060b', m: '#07060b', l: '#07060b', h: '#07060b' } }, 1, 1); put(g, 3, 2, M.violet.h); return g; })();
  I.move = (() => { const g = grid(9, 9); shade(g, ['...B...', '..BBB..', '.BBBBB.', 'BBBBBBB', '.BBBBB.', '..BBB..', '...B...'], { B: M.amber }, 1, 1); return g; })();
  /* Figures on the board stand on a base: a disc seen at an angle, its top lit from the top left, its rim in shadow,
   * and under it a hard shadow on the floor (falling down and to the right). Scaled with the cell, like the sprites. */
  function pedestal(m) {
    const W = 26, H = 10, top = (x, y) => ((x + .5 - 13) / 12) ** 2 + ((y + .5 - 3.6) / 2.9) ** 2 <= 1;
    const side = (x, y) => ((x + .5 - 13) / 12) ** 2 + ((y + .5 - 5.6) / 2.9) ** 2 <= 1;
    const any = (x, y) => top(x, y) || side(x, y), g = grid(W, H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      let c = null;
      if (top(x, y)) {
        const edgeTL = !top(x, y - 1) || !top(x - 1, y), edgeBR = !top(x, y + 1) || !top(x + 1, y);
        c = edgeTL ? (x < 13 ? m.h : m.l) : edgeBR ? m.d : x < 9 && y < 4 ? m.l : m.m;
      } else if (side(x, y)) c = x > 16 ? m.o : m.d;
      else if (any(x - 1, y) || any(x + 1, y) || any(x, y - 1) || any(x, y + 1)) c = m.o;
      put(g, x, y, c);
    }
    return g;
  }
  I['base-you'] = pedestal(M.brass);
  I['base-foe'] = pedestal(M.violet);
  I['base-hid'] = pedestal({ o: '#07060b', d: '#24212e', m: '#353042', l: '#4b4559', h: '#6a6478' });
  I['pshadow'] = (() => { const g = grid(28, 7); for (let y = 0; y < 7; y++) for (let x = 0; x < 28; x++) if (((x + .5 - 14) / 13.5) ** 2 + ((y + .5 - 3.5) / 3.2) ** 2 <= 1) put(g, x, y, 'rgba(3,2,6,.62)'); return g; })();
  /* Rank marks (owner, 8 Dec 2026: the flat plates looked cheap beside the art, and were hard to see). Each rank is a
   * numeral drawn by hand, bold (two-pixel strokes), on a badge of its own shape: yours a brass shield with the numeral
   * cut into it (dark in the groove, the lip below and right of it catching the light); theirs a dark violet seal
   * with the numeral raised in bone (its shadow below and right). Shapes differ as well as colours. Two sizes: rk-*
   * on a board of 600 px and more, rks-* below. Each is a strip of ten (0 to 9); the stylesheet picks one. */
  const NUM = {
    0: ['.XXXXX.', 'XX...XX', 'XX..XXX', 'XX.X.XX', 'XXX..XX', 'XX...XX', 'XX...XX', 'XX...XX', '.XXXXX.'],
    1: ['...XX..', '..XXX..', '.XXXX..', '...XX..', '...XX..', '...XX..', '...XX..', '...XX..', '.XXXXXX'],
    2: ['.XXXXX.', 'XX...XX', '.....XX', '....XX.', '...XX..', '..XX...', '.XX....', 'XX.....', 'XXXXXXX'],
    3: ['.XXXXX.', 'XX...XX', '.....XX', '...XXX.', '...XXX.', '.....XX', '.....XX', 'XX...XX', '.XXXXX.'],
    4: ['....XX.', '...XXX.', '..XXXX.', '.XX.XX.', 'XX..XX.', 'XXXXXXX', '....XX.', '....XX.', '...XXXX'],
    5: ['XXXXXXX', 'XX.....', 'XX.....', 'XXXXXX.', '.....XX', '.....XX', '.....XX', 'XX...XX', '.XXXXX.'],
    6: ['..XXXX.', '.XX....', 'XX.....', 'XXXXXX.', 'XX...XX', 'XX...XX', 'XX...XX', 'XX...XX', '.XXXXX.'],
    7: ['XXXXXXX', 'XX...XX', '.....XX', '....XX.', '...XX..', '...XX..', '..XX...', '..XX...', '..XX...'],
    8: ['.XXXXX.', 'XX...XX', 'XX...XX', '.XXXXX.', 'XX...XX', 'XX...XX', 'XX...XX', 'XX...XX', '.XXXXX.'],
    9: ['.XXXXX.', 'XX...XX', 'XX...XX', 'XX...XX', '.XXXXXX', '.....XX', '.....XX', '....XX.', '.XXXX..'],
  };
  const NUM_S = {
    0: ['.XXX.', 'X...X', 'X..XX', 'X.X.X', 'XX..X', 'X...X', '.XXX.'],
    1: ['..X..', '.XX..', 'X.X..', '..X..', '..X..', '..X..', 'XXXXX'],
    2: ['.XXX.', 'X...X', '....X', '...X.', '..X..', '.X...', 'XXXXX'],
    3: ['XXXX.', '....X', '....X', '.XXX.', '....X', '....X', 'XXXX.'],
    4: ['...X.', '..XX.', '.X.X.', 'X..X.', 'XXXXX', '...X.', '...X.'],
    5: ['XXXXX', 'X....', 'XXXX.', '....X', '....X', 'X...X', '.XXX.'],
    6: ['..XX.', '.X...', 'X....', 'XXXX.', 'X...X', 'X...X', '.XXX.'],
    7: ['XXXXX', '....X', '...X.', '..X..', '.X...', '.X...', '.X...'],
    8: ['.XXX.', 'X...X', 'X...X', '.XXX.', 'X...X', 'X...X', '.XXX.'],
    9: ['.XXX.', 'X...X', 'X...X', '.XXXX', '....X', '...X.', '.XX..'],
  };
  /* Each expedition's soldiers wear their own badge (owner, 8 Dec 2026: "stylize the shields for each expedition"):
   * the Grand Army a brass shield, the Dig a chipped clay tablet, the Burglars a lock's iron escutcheon, the Order a
   * sea-green vesica, the Kennel a dog tag, the Asylum a porcelain ward plate, the Works a copper cog, the Watch a
   * pewter star. All in the same box (17x19, small 11x13), so each sits on its piece alike. The horrors keep one: a
   * violet seal. Silhouettes are functions of (x, y) in a W x H box. */
  const inBox = (W, H, x, y) => x >= 0 && y >= 0 && x < W && y < H;
  const SHAPE = {
    shield: (W, H) => (x, y) => { if (!inBox(W, H, x, y)) return false; const cx = (W - 1) / 2, top = Math.round(H * .55); if (y < top) return !(y === 0 && (x === 0 || x === W - 1)); const k = (y - top) / (H - 1 - top); return Math.abs(x - cx) <= cx * (1 - k * k * .92) + .2; },
    seal: (W, H) => (x, y) => inBox(W, H, x, y) && ((x + .5 - W / 2) / (W / 2)) ** 2 + ((y + .5 - H / 2) / (H / 2)) ** 2 <= 1.02,
    // a clay tablet: rounded corners, a corner broken off at the top right, a nick on the left
    tablet: (W, H) => (x, y) => { if (!inBox(W, H, x, y)) return false; const r = 2, cxr = x < r ? r - x : x > W - 1 - r ? x - (W - 1 - r) : 0, cyr = y < r ? r - y : y > H - 1 - r ? y - (H - 1 - r) : 0; if (cxr * cxr + cyr * cyr > r * r + .5) return false; if (x + (H - 1 - y) * 0 > W - 1 - Math.max(0, 4 - y) && y < 4) return false; return !(x === 0 && (y === Math.round(H * .6) || y === Math.round(H * .6) + 1)); },
    // a lock's escutcheon: a round head on a tapering plate, its foot rounded
    escutcheon: (W, H) => (x, y) => { if (!inBox(W, H, x, y)) return false; const cx = (W - 1) / 2, hr = (W - 1) / 2 + .3, hy = hr; if (y <= hy) return (x - cx) ** 2 + (y - hy) ** 2 <= hr * hr + .5; const k = (y - hy) / (H - 1 - hy); const half = hr * (1 - k * .32); if (y >= H - 2) return Math.abs(x - cx) <= half - (y - (H - 3)) * 1.2; return Math.abs(x - cx) <= half + .2; },
    // a vesica: two arcs meeting in points above and below
    vesica: (W, H) => (x, y) => { if (!inBox(W, H, x, y)) return false; const cx = (W - 1) / 2, cy = (H - 1) / 2, ry = H / 2, rx = W / 2 + .2; const t = (y - cy) / ry; return Math.abs(x - cx) <= rx * Math.sqrt(Math.max(0, 1 - t * t)) * (1 - .25 * t * t) + .3; },
    // a dog tag: a rounded slab with a hole at the top for its ring
    tag: (W, H) => (x, y) => { if (!inBox(W, H, x, y)) return false; const r = Math.min(4, Math.floor(W / 3)), cxr = x < r ? r - x : x > W - 1 - r ? x - (W - 1 - r) : 0, cyr = y < r ? r - y : y > H - 1 - r ? y - (H - 1 - r) : 0; if (cxr * cxr + cyr * cyr > r * r + .6) return false; const hx = (W - 1) / 2, hy = W > 12 ? 2.5 : 1.5; return (x - hx) ** 2 + (y - hy) ** 2 > (W > 12 ? 1.6 : .6); },
    // a ward plate: an octagon, its corners cut
    octagon: (W, H) => (x, y) => { if (!inBox(W, H, x, y)) return false; const c = W > 12 ? 4 : 3, dx = Math.min(x, W - 1 - x), dy = Math.min(y, H - 1 - y); return dx + dy >= c; },
    // a cog and a star badge: a round boss for the numeral (here), the teeth or the points behind it (UNDER)
    boss: (W, H) => (x, y) => inBox(W, H, x, y) && Math.hypot(x + .5 - W / 2, (y + .5 - H / 2) * W / H * .96) <= W / 2 - (W > 12 ? 1.6 : .9),
  };
  const UNDER = {
    cog: (W, H) => (x, y) => { if (!inBox(W, H, x, y)) return false; const dx = x + .5 - W / 2, dy = (y + .5 - H / 2) * W / H, d = Math.hypot(dx, dy), n = W > 12 ? 8 : 6; return d <= W / 2 + .2 && Math.cos(Math.atan2(dy, dx) * n + .4) > .1; },
    star: (W, H) => (x, y) => { if (!inBox(W, H, x, y)) return false; const dx = x + .5 - W / 2, dy = (y + .5 - H / 2) * W / H, d = Math.hypot(dx, dy), a = Math.atan2(dy, dx) + Math.PI / 2; const k = 1 - Math.abs(((a / (Math.PI / 3)) % 1 + 1) % 1 - .5) * 2; return d <= W / 2 + .4 && k > d / (W / 2) * .8 - .1; },
  };
  function rankBadge(W, H, inside, face, glyph, gx, gy, style) {
    const g = grid(W, H);
    // what stands behind the face (a cog's teeth, a star's points): darker, lit on its top-left edges
    if (style.under) for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const u = style.under;
      if (!u(x, y) || inside(x, y)) continue;
      const edge = !u(x - 1, y) || !u(x + 1, y) || !u(x, y - 1) || !u(x, y + 1);
      put(g, x, y, edge ? face.o : (!u(x - 1, y) || !u(x, y - 1)) ? face.l : face.d);
    }
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if (!inside(x, y)) continue;
      const edge = !inside(x - 1, y) || !inside(x + 1, y) || !inside(x, y - 1) || !inside(x, y + 1);
      const rim = !edge && (!inside(x - 2, y) || !inside(x + 2, y) || !inside(x, y - 2) || !inside(x, y + 2));
      // the rim lit on the top and left, in shade on the bottom and right; the face flat (a fleck of grain if it has one)
      const tl = !inside(x - 2, y) || !inside(x, y - 2), br = !inside(x + 2, y) || !inside(x, y + 2);
      const f = face.g && hash(x, y, W) < .14 ? face.g : face.f;
      put(g, x, y, edge ? face.o : rim ? (tl && !br ? face.h : br && !tl ? face.d : face.l) : f);
    }
    const on = (x, y) => y >= 0 && y < glyph.length && x >= 0 && x < glyph[0].length && glyph[y][x] === 'X';
    for (let y = -1; y <= glyph.length; y++) for (let x = -1; x <= glyph[0].length; x++) {
      const X = gx + x, Y = gy + y;
      if (on(x, y)) put(g, X, Y, style.ink);
      else if (style.lip && (on(x - 1, y) || on(x, y - 1))) put(g, X, Y, style.lip);   // the light caught below and right of a cut
      else if (style.drop && on(x - 1, y - 1)) put(g, X, Y, style.drop);               // a raised numeral's shadow
    }
    if (style.post) style.post(g, W, H);
    return g;
  }
  function rankStrip(W, H, inside, face, glyphs, style) {
    const n0 = glyphs.length || Object.keys(glyphs).length, s = grid(W * n0, H);
    for (let n = 0; n < n0; n++) {
      const gl = glyphs[n], b = rankBadge(W, H, inside, face, gl, Math.floor((W - gl[0].length) / 2), style.gy + (gl.dy || 0), style);
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) put(s, n * W + x, y, get(b, x, y));
    }
    return s;
  }
  const rivet = (c, d) => (g, x, y) => { put(g, x, y, c); put(g, x + 1, y + 1, d); };
  // face: o outline, h lit rim, l rim, d shaded rim, f face, g grain. ink: cut (a dark groove, a lit lip), raised (a
  // light numeral, its shadow) or painted (ink alone).
  const BADGES = {
    grandarmy: { shape: 'shield', face: { o: M.brass.o, h: M.brass.h, l: '#d8ae58', d: M.brass.d, f: '#c89c48' }, ink: { ink: '#2a1808', lip: '#f6e2a0' } },
    dig: { shape: 'tablet', face: { o: '#1e0d06', h: '#e8a47a', l: '#c87850', d: '#6e3018', f: '#b0603a', g: '#9a5030' }, ink: { ink: '#3a160a', lip: '#e8a47a' } },
    burglars: { shape: 'escutcheon', face: { o: '#07060b', h: '#6a6478', l: '#4b4559', d: '#16141d', f: '#26232f', g: '#2e2a38' }, ink: { ink: '#e8c060', drop: '#07060b' },
      post: (g, W, H) => { if (W > 12) { const x = Math.floor(W / 2); rivet('#c89c48', '#5c3f16')(g, x, 1); rivet('#c89c48', '#5c3f16')(g, x, H - 3); } } },
    order: { shape: 'vesica', face: { o: '#04120f', h: '#9ae0c8', l: '#4fa58e', d: '#1a4a40', f: '#1f5f52', g: '#236a5c' }, ink: { ink: '#dff6ea', drop: '#04120f' } },
    kennel: { shape: 'tag', face: { o: '#0c0d12', h: '#f2f4f8', l: '#c8ccd6', d: '#5c606c', f: '#a8adb8', g: '#9aa0ac' }, ink: { ink: '#24262e', lip: '#eef0f6' } },
    asylum: { shape: 'octagon', face: { o: '#0a1030', h: '#5a7ad8', l: '#2a4aa8', d: '#122060', f: '#f2f0ea', g: '#e6e2d8' }, ink: { ink: '#1a2e88' } },
    works: { shape: 'boss', under: 'cog', face: { o: '#1a0a04', h: '#f0b080', l: '#c8784a', d: '#5c2a12', f: '#7a3e1c', g: '#70381a' }, ink: { ink: '#f8d4a8', drop: '#1a0a04' } },
    watch: { shape: 'boss', under: 'star', face: { o: '#080a12', h: '#eef0f6', l: '#b4bacb', d: '#4a5068', f: '#9aa2b6', g: '#929aae' }, ink: { ink: '#141a30', lip: '#eef0f6' } },
  };
  const BADGE_GY = { shield: [3, 2], tablet: [5, 3], escutcheon: [5, 3], vesica: [5, 3], tag: [6, 4], octagon: [5, 3], boss: [5, 3] };
  for (const [id, b] of Object.entries(BADGES)) {
    const und = (W, H) => b.under ? UNDER[b.under](W, H) : null;
    I['rk-' + id] = rankStrip(17, 19, SHAPE[b.shape](17, 19), b.face, NUM, { ...b.ink, post: b.post, under: und(17, 19), gy: BADGE_GY[b.shape][0] });
    // the small badge is too small for a lip: plain ink, its shadow kept for a raised numeral
    I['rks-' + id] = rankStrip(11, 13, SHAPE[b.shape](11, 13), b.face, NUM_S, { ink: b.ink.ink, drop: b.ink.drop, post: b.post, under: und(11, 13), gy: BADGE_GY[b.shape][1] });
  }
  const RK_FOE = { o: M.violet.o, h: '#e0a0e8', l: '#a04fae', d: '#3e1c4a', f: '#2a1232' }, RAISED = { ink: '#f6efd9', drop: '#07030a' };
  I['rk-foe'] = rankStrip(17, 17, SHAPE.seal(17, 17), RK_FOE, NUM, { ...RAISED, gy: 3 });
  I['rks-foe'] = rankStrip(11, 11, SHAPE.seal(11, 11), RK_FOE, NUM_S, { ...RAISED, gy: 2 });
  /* The clash's badges (ui.js playClash): the same badges, large (25x29, theirs 27x27), the numerals doubled with their
   * corners eased (scale2x), and three more faces: 10 a trap (a burst), 11 the book, 12 bare (a rank past 9 is written
   * over it). Each flies off its piece to meet the other's. */
  function scale2x(gl) {
    const H = gl.length, W = gl[0].length, at = (x, y) => y >= 0 && y < H && x >= 0 && x < W && gl[y][x] === 'X';
    const out = Array.from({ length: H * 2 }, () => new Array(W * 2).fill('.'));
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const P = at(x, y), A = at(x, y - 1), B = at(x + 1, y), Cc = at(x - 1, y), Dd = at(x, y + 1);
      const e = [Cc === A && Cc !== Dd && A !== B ? A : P, A === B && A !== Cc && B !== Dd ? B : P, Dd === Cc && Dd !== B && Cc !== A ? Cc : P, B === Dd && B !== A && Dd !== Cc ? Dd : P];
      out[y * 2][x * 2] = e[0] ? 'X' : '.'; out[y * 2][x * 2 + 1] = e[1] ? 'X' : '.'; out[y * 2 + 1][x * 2] = e[2] ? 'X' : '.'; out[y * 2 + 1][x * 2 + 1] = e[3] ? 'X' : '.';
    }
    return out.map(r => r.join(''));
  }
  const NUM_L = Array.from({ length: 10 }, (_, n) => scale2x(NUM[n]));
  NUM_L.push(
    // a trap: a burst of spikes
    ['......XX......', '......XX......', '..X...XX...X..', '..XX..XX..XX..', '...XX.XX.XX...', '....XXXXXX....', 'XXXXXXXXXXXXXX', 'XXXXXXXXXXXXXX',
      '....XXXXXX....', '...XX.XX.XX...', '..XX..XX..XX..', '..X...XX...X..', '......XX......', '......XX......', '..............', '..............', '..............', '..............'],
    // the book: standing, its pages at the right, a band across it
    ['.XXXXXXXXXX...', 'XX........XX..', 'XX........XXX.', 'XX.XXXXXX.XXX.', 'XX........XXX.', 'XX.XXXXXX.XXX.', 'XX........XXX.', 'XXXXXXXXXXXXX.',
      'XX........XXX.', 'XX.XXXXX..XXX.', 'XX........XXX.', 'XX........XXX.', 'XX........XXX.', 'XXXXXXXXXXXXX.', '.XXXXXXXXXXXX.', '..............', '..............', '..............'],
    ['..............']);
  NUM_L[10].dy = 2; NUM_L[11].dy = 1;
  const BADGE_GY_L = { shield: 4, tablet: 6, escutcheon: 7, vesica: 6, tag: 7, octagon: 6, boss: 6 };
  for (const [id, b] of Object.entries(BADGES)) {
    I['rkl-' + id] = rankStrip(25, 29, SHAPE[b.shape](25, 29), b.face, NUM_L, { ...b.ink, post: b.post, under: b.under ? UNDER[b.under](25, 29) : null, gy: BADGE_GY_L[b.shape] });
  }
  I['rkl-foe'] = rankStrip(27, 27, SHAPE.seal(27, 27), RK_FOE, NUM_L, { ...RAISED, gy: 5 });
  // A clash's loser: its badge cracks, a jagged split from top to foot, lit on its left lip.
  I['rkl-crack'] = (() => {
    const g = grid(27, 29), path = [13, 13, 12, 12, 11, 12, 13, 14, 14, 13, 12, 12, 13, 14, 15, 15, 14, 13, 13, 12, 11, 11, 12, 13, 14, 14, 13, 13, 12];
    path.forEach((x, y) => { put(g, x, y, '#07060b'); put(g, x + 1, y, y % 3 ? '#07060b' : null); put(g, x - 1, y, '#f6efd9'); });
    for (const [x, y] of [[15, 6], [16, 7], [17, 7], [10, 18], [9, 19], [8, 19], [16, 15], [17, 16]]) put(g, x, y, '#07060b');
    return g;
  })();
  FD.RANK_BADGES = Object.keys(BADGES);
  /* The gilt badges (docs/ACCESSIONS.md 4): each expedition's badge in gold leaf, the accession of its Terror 5 seal.
   * Worn off the fight (the cards' art, ui.js rankedArt); the board keeps the plain badge. Its shape is the expedition's
   * own, its face gold with a fleck of leaf, the numeral cut, and a glint at its top left. */
  const GILT = { o: '#2a1804', h: '#fff2b8', l: '#f2cc58', d: '#8a5a10', f: '#e2ae34', g: '#f6d470' };
  const glint = (g, W, H, inside) => { for (let y = 1; y < H; y++) for (let x = 1; x < W; x++) if (inside(x, y) && inside(x - 1, y) && inside(x, y - 1) && !inside(x - 2, y - 2)) { put(g, x + 1, y + 1, '#ffffff'); put(g, x + 2, y + 1, '#fff2b8'); put(g, x + 1, y + 2, '#fff2b8'); return; } };
  for (const [id, b] of Object.entries(BADGES)) {
    const inside = SHAPE[b.shape](17, 19);
    I['rkg-' + id] = rankStrip(17, 19, inside, GILT, NUM, { ink: '#3a2206', lip: '#fff6c8', under: b.under ? UNDER[b.under](17, 19) : null, gy: BADGE_GY[b.shape][0],
      post: (g, W, H) => { if (b.post) b.post(g, W, H); glint(g, W, H, inside); } });
  }
  /* ---------- The restricted stacks (owner, 2 Dec 2026): the screens between fights ----------
   * Deep shelves with gaps where something watches, a violet fog over their floor, ink dripping from a heading,
   * a candle's burn. The wear on each card and page (damp edges, mould) is drawn to its size in ui.js. */
  const BAY = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5], dth = (x, y) => BAY[(y & 3) * 4 + (x & 3)] / 16;
  const seeded = n => { let v = (n * 2654435761 >>> 0) % 2147483647 || 7; return () => (v = v * 16807 % 2147483647) / 2147483647; };
  I['tex-deep'] = (() => {
    const W = 160, H = 80, g = grid(W, H), R = seeded(11), books = ['#1d1828', '#241c2c', '#1a1622', '#2a1f2e', '#181420', '#22192a'];
    for (let i = 0; i < W * H; i++) g.px[i] = '#07060b';
    for (let shelf = 0; shelf < 2; shelf++) {
      const y0 = shelf * 40;
      for (let x = 0; x < W;) {
        const bw = 3 + Math.floor(R() * 4), bh = 22 + Math.floor(R() * 12), col = books[Math.floor(R() * books.length)];
        if (R() < .08) { x += bw + 4; continue; }   // a gap: the dark behind the books
        for (let y = y0 + 36 - bh; y < y0 + 36; y++) for (let k = 0; k < bw && x + k < W; k++) put(g, x + k, y, k === bw - 1 ? '#0d0b12' : col);
        if (R() < .3) for (let k = 0; k < bw - 1 && x + k < W; k++) put(g, x + k, y0 + 40 - bh, '#3a2d40');
        x += bw;
      }
      for (let x = 0; x < W; x++) { put(g, x, y0 + 36, '#251d2e'); for (let y = 37; y < 40; y++) put(g, x, y0 + y, '#14101b'); }
    }
    return g;
  })();
  I['fog-floor'] = (() => {
    const W = 64, H = 48, g = grid(W, H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const t = y / H + Math.sin(x * Math.PI / 32) * .06;
      if (dth(x, y) < Math.min(.8, t * 1.1)) put(g, x, y, 'rgba(58,26,68,.6)');
    }
    return g;
  })();
  I['eyes'] = (() => {
    const g = grid(16, 5);
    for (const x0 of [2, 10]) { put(g, x0, 2, '#8fc26a'); put(g, x0 + 1, 2, '#c7e88a'); put(g, x0 + 2, 2, '#8fc26a'); put(g, x0 + 1, 1, '#2f5e3f'); put(g, x0 + 1, 3, '#2f5e3f'); }
    return g;
  })();
  I['drip'] = (() => {
    const g = grid(120, 12), R = seeded(5);
    for (let x = 4; x < 116; x++) { put(g, x, 0, M.violet.m); if (R() < .5) put(g, x, 1, M.violet.d); }
    for (let k = 0; k < 9; k++) {
      const x = 8 + Math.floor(R() * 104), len = 2 + Math.floor(R() * 9);
      for (let y = 1; y < len; y++) put(g, x, y, y === len - 1 ? M.violet.l : M.violet.m);
      put(g, x + 1, len - 1, M.violet.d);
    }
    return g;
  })();
  I['burn'] = (() => {
    const W = 40, H = 40, g = grid(W, H), R = seeded(9), cx = W - 6, cy = 6;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const d = Math.hypot(x - cx, y - cy) + Math.sin(Math.atan2(y - cy, x - cx) * 7) * 2 + R() * 1.5;
      if (d < 13) put(g, x, y, '#07060b');
      else if (d < 15) put(g, x, y, '#2a1408');
      else if (d < 18 && dth(x, y) < (18 - d) / 4) put(g, x, y, 'rgba(110,60,20,.55)');
    }
    return g;
  })();
  // A deployment swap target.
  I.swap = (() => { const g = grid(9, 9); shade(g, ['...B...', '..B.B..', '.B...B.', 'B.....B', '.B...B.', '..B.B..', '...B...'], { B: M.amber }, 1, 1); return g; })();
  // Status gems.
  for (const [k, m] of [['good', M.moss], ['bad', M.blood], ['warn', M.amber], ['eld', M.violet], ['dim', M.slate]]) {
    I['gem-' + k] = (() => { const g = grid(8, 8); shade(g, ['.GGGG.', 'GGGGGG', 'GGGGGG', 'GGGGGG', '.GGGG.', '..GG..'], { G: m }, 1, 1); put(g, 2, 2, '#ffffff'); return g; })();
  }
  // A punched hole for the catalogue cards.
  I.hole = (() => { const g = grid(8, 6); shade(g, ['.HHHH.', 'HHHHHH', 'HHHHHH', '.HHHH.'], { H: { o: M.paper.d, h: '#07060b', l: '#07060b', m: '#140f12', d: '#3a2d22' } }, 1, 1); return g; })();
  // A strike for the fallen in the army columns: a red cross drawn in pixels.
  I.strike = (() => {
    const g = grid(16, 16);
    for (let i = 1; i < 15; i++) { put(g, i, i, M.blood.l); put(g, 15 - i, i, M.blood.l); put(g, i + 1, i, M.blood.o); put(g, 14 - i, i, M.blood.o); }
    return g;
  })();
  // The pin that holds the coach's note.
  I.pin = (() => { const g = grid(9, 10); shade(g, ['..RRR..', '.RRRRR.', '.RRRRR.', '..RRR..', '...K...', '...K...', '...K...'], { R: M.blood, K: '#6b6478' }, 1, 1); return g; })();

  // Background: the stacks, books on dark shelves between the uprights of a bookcase, barely lit.
  I['tex-stacks'] = (() => {
    const W = 160, H = 72, g = grid(W, H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) put(g, x, y, '#0b0910');
    const plank = 66;
    const tones = ['#100d15', '#110e17', '#0f0c14', '#13101a', '#120e16'];
    let x = 5, i = 0;
    while (x < W - 1) {
      const w = 2 + Math.floor(hash(i, 3) * 3);
      if (hash(i, 17) < 0.1) { x += 2 + Math.floor(hash(i, 5) * 5); i++; continue; }
      const top = plank - 30 - Math.floor(hash(i, 7) * 16), tone = tones[Math.floor(hash(i, 11) * tones.length)];
      const band = top + 4 + Math.floor(hash(i, 13) * 8);
      const lean = hash(i, 19) < 0.06 && w === 2;
      for (let yy = top; yy < plank; yy++) for (let xx = x; xx < Math.min(W, x + w); xx++) {
        const sx = lean ? xx + Math.floor((plank - yy) / 10) : xx;
        let c = tone;
        if (xx === x) c = '#09070c';
        if (yy === top) c = '#16121b';
        if (yy === band && w > 2) c = '#17121c';
        put(g, Math.min(W - 1, sx), yy, c);
      }
      x += w; i++;
    }
    for (let x2 = 0; x2 < W; x2++) { put(g, x2, plank, '#120e17'); put(g, x2, plank + 1, '#0e0b12'); for (let y = plank + 2; y < H; y++) put(g, x2, y, '#08060b'); }
    // The bookcase's upright.
    for (let y = 0; y < H; y++) { put(g, 0, y, '#08060b'); put(g, 1, y, '#141019'); put(g, 2, y, '#100c14'); put(g, 3, y, '#0d0a11'); put(g, 4, y, '#08060b'); }
    return g;
  })();
  // The map: a dark survey chart with a faint grid.
  I['tex-chart'] = (() => {
    const W = 64, H = 64, g = grid(W, H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const v = hash(x, y, 21);
      let c = v < 0.06 ? '#2b2119' : v > 0.97 ? '#221a13' : '#261e17';
      if (x % 16 === 0 || y % 16 === 0) c = (x + y) % 2 ? '#2e241b' : '#2b2219';
      put(g, x, y, c);
    }
    return g;
  })();
  I['tex-paper'] = (() => { const g = grid(16, 16); for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) put(g, x, y, paperFill(x, y)); return g; })();
  I['tex-velvet'] = (() => { const g = grid(16, 16); for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) put(g, x, y, twill(x, y)); return g; })();

  // A compass rose inked on the chart, north in red.
  I.compass = (() => {
    const N = 31, g = grid(N, N), c = 15, ink = '#6e5a42', dark = '#4a3b2b', red = '#a8323a';
    for (let a = 0; a < 360; a += 2) { const r = 11, x = Math.round(c + Math.cos(a * Math.PI / 180) * r), y = Math.round(c + Math.sin(a * Math.PI / 180) * r); put(g, x, y, (a / 2) % 3 === 0 ? null : dark); }
    const ray = (dx, dy, len, col, col2) => {
      for (let i = 1; i <= len; i++) {
        const w = Math.max(0, Math.floor((len - i) / 4));
        for (let k = -w; k <= w; k++) {
          const x = c + dx * i + (dy ? k : 0), y = c + dy * i + (dx ? k : 0);
          put(g, x, y, k < 0 ? col : k > 0 ? col2 : col);
        }
      }
    };
    ray(0, -1, 14, red, '#6e1a20'); ray(0, 1, 12, ink, dark); ray(-1, 0, 12, ink, dark); ray(1, 0, 12, ink, dark);
    for (const [dx, dy] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) for (let i = 1; i < 7; i++) put(g, c + dx * i, c + dy * i, dark);
    put(g, c, c, '#c2b597');
    return g;
  })();
  // Map rooms: a seal for each kind of state.
  function disc(r, m, extra) {
    const D = r * 2 + 2, g = grid(D + 1, D + 1), rows = [];
    for (let y = 0; y < r * 2; y++) { let s = ''; for (let x = 0; x < r * 2; x++) { const dx = x - r + 0.5, dy = y - r + 0.5; s += dx * dx + dy * dy <= r * r ? 'D' : '.'; } rows.push(s); }
    shade(g, rows, { D: m }, 1, 1);
    // An inner ring: the seal's raised rim.
    for (let y = 0; y < r * 2; y++) for (let x = 0; x < r * 2; x++) {
      const dx = x - r + 0.5, dy = y - r + 0.5, d = Math.sqrt(dx * dx + dy * dy);
      if (d < r - 2 && d >= r - 3) put(g, x + 1, y + 1, dx + dy < 0 ? m.d : m.l);
      else if (d < r - 3) put(g, x + 1, y + 1, extra || m.m);
    }
    dropShadow(g, 1);
    return g;
  }
  I['node'] = disc(12, M.iron, '#1f1b29');
  I['node-open'] = disc(12, M.brass, '#3a2a14');
  I['node-here'] = disc(12, M.amber, '#4a2a0c');
  I['node-done'] = disc(12, { o: '#07060b', d: '#16131e', m: '#201c29', l: '#2b2636', h: '#363042' }, '#16131e');
  I['node-boss'] = disc(20, M.violet, '#1e0d24');
  I['node-boss-open'] = disc(20, M.blood, '#2a0a10');
  // A wax seal for what is still locked.
  I.seal = (() => { const g = disc(14, M.blood, '#8f1f27'); shade(g, ['..KKK..', '.K...K.', 'K..K..K', '.K...K.', '..KKK..'], { K: { o: '#4a1218', d: '#5a1218', m: '#5a1218', l: '#5a1218', h: '#5a1218' } }, 12, 13, { outline: false }); return g; })();
  // The six seals on an expedition card: unwon iron, won brass, Terror 5 violet (docs/TERRORS.md 5).
  const waxSeal = mat => {
    const g = grid(9, 9);
    shade(g, ['...OOO...', '..OOOOO..', '.OOOOOOO.', 'OOOOOOOOO', 'OOOO.OOOO', 'OOOOOOOOO', '.OOOOOOO.', '..OOOOO..', '...OOO...'], { O: mat }, 0, 0);
    return g;
  };
  I['seal-off'] = waxSeal(M.iron);
  I['seal-on'] = waxSeal(M.brass);
  I['seal-top'] = waxSeal(M.violet);
  // A medallion for a master's portrait in the fight bar.
  I.medal = disc(11, M.violet, '#160b1b');

  // The scrollbar's thumb.
  A.thumb = frame({
    t: 3, r: 2, b: 3, l: 2, e: 8, fill: M.brass.m,
    p: { top: [M.brass.o, M.brass.h, M.brass.l], left: [M.brass.o, M.brass.l], right: [M.brass.o, M.brass.d], bottom: [M.brass.o, M.brass.d, M.brass.d] },
  });

  // Ward and tide-book engravings. The same steps move each scene and its shadow across the original grain.
  for (const scene of ['ward', 'tide']) {
    const width = 96, height = 44, sheet = grid(width * 6, height);
    for (let f = 0; f < 6; f++) {
      const g = grid(width, height);
      const rect = (x, y, w, h, color) => {
        for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) put(g, xx, yy, color);
      };
      for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
        const f = hash(x, y, 57), mortar = y % 7 === 6 || (x + (y > 20 ? 5 : 0)) % 12 === 11;
        let c = mortar ? '#130e18' : f < .21 ? '#362838' : '#2a1e2f';
        if (!mortar && y % 7 === 0) c = '#473245';
        put(g, x, y, c);
      }
      if (scene === 'ward') {
        const open = [0, 1, 4, 8, 5, 1][f];
        rect(27, 5, 42, 36, '#100a15');
        rect(28, 4, 41, 2, '#987360');
        rect(27, 5, 2, 35, '#987360');
        rect(66, 7, 3, 35, '#38252e');
        for (let i = 0; i < 4; i++) {
          const x = 31 + i * 7 + Math.floor(open * i / 5);
          rect(x, 7, 3, 32, '#4d3849');
          rect(x, 7, 1, 31, '#987064');
          rect(x + 2, 8, 1, 31, '#261b2a');
        }
        rect(31, 20, 33, 2, '#665062');
        rect(39 + open, 18, 6, 5, '#a57949');
        rect(42 + open, 19, 1, 3, '#39242d');
        // The shadow's wrist slips between the bars and keeps reaching when the padlock moves back.
        const trail = [0, 2, 5, 11, 8, 4][f];
        for (let i = 0; i <= trail; i++) {
          const y = 29 - Math.floor(i / 4);
          rect(54 + i, y, 3, 3, i < 3 ? '#7a5668' : '#aa7d88');
          put(g, 54 + i, y, '#c6a293');
        }
        for (const x of [15, 78]) {
          rect(x, 27, 2, 9, '#ac8154');
          rect(x, 25 - f % 3, 1, 2 + f % 3, '#f3ad58');
        }
      } else {
        const swell = [0, 1, 3, 5, 3, 2][f];
        // A drowned threshold and hands under moving water.
        for (let x = 19; x <= 76; x++) {
          const n = Math.abs(48 - x), top = 5 + Math.floor(n * n / 74);
          for (let y = top; y < 37; y++) {
            const edge = y < top + 2 || x <= 21 || x >= 75;
            put(g, x, y, edge ? (x < 49 ? '#765864' : '#4b384b') : '#120b21');
          }
        }
        for (let y = 29 - swell; y < 44; y++) for (let x = 0; x < width; x++) {
          const wave = Math.round(Math.sin((x + f * 4 + y) / 7) * 2);
          if (y + wave < 29 - swell) continue;
          const c = (y + wave) % 5 === 0 ? '#8a788e' : (x + 3 * y) % 47 < 3 ? '#65516f' : '#32273f';
          put(g, x, y, c);
        }
        for (const [x, y] of [[39, 32], [54, 35]]) {
          rect(x, y - swell, 5, 8, '#6b505d');
          for (let i = 0; i < 3; i++) rect(x + i * 2, y - 4 - swell - (i + f) % 3, 1, 6, '#c2a68b');
        }
        rect(46 - f, 24 - swell, 10, 3, '#c6ab83');
        rect(51 - f, 25 - swell, 1, 1, '#795548');
      }
      for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) put(sheet, f * width + x, y, g.px[y * width + x]);
    }
    I['night-' + scene] = sheet;
  }

  I['admission-strap'] = (() => {
    const g = grid(20, 5);
    shade(g, ['.WWWWWWWWWWWWWWWWW..', 'WWWWWWWWWWWWWWWWWWWW', 'WWWWWW**WWWWWWWWWWWW', 'WWWWWW**WWWWWWWWWWWW', '..WWWWWWWWWWWWWWWWW.'],
      { W: M.oak }, 0, 0, { rivet: M.brass });
    put(g, 8, 2, '#deb16a'); put(g, 8, 3, '#8a593e');
    return g;
  })();

  // Copperplate prints for the six rites, each in six frames at the same scale as the room's other engravings.
  for (const [id, draw] of Object.entries({
    lateHour(g, f, rect) {
      const face = M.brass;
      for (let y = 3; y <= 28; y++) for (let x = 7; x <= 40; x++) {
        const dx = x - 23, dy = y - 15, d = dx * dx + dy * dy;
        if (d < 153) put(g, x, y, d > 116 ? (dx + dy < 0 ? face.l : face.d) : '#211a26');
      }
      for (const [x, y] of [[23, 6], [23, 24], [14, 15], [32, 15], [17, 9], [29, 9], [17, 21], [29, 21]]) {
        put(g, x, y, face.m);
      }
      const a = -Math.PI * f / 4;
      for (let i = 1; i < 9; i++) {
        put(g, 23 + Math.round(Math.sin(a) * i), 15 - Math.round(Math.cos(a) * i), M.bone.h);
        put(g, 23 + Math.round(Math.sin(a + .65) * i), 15 - Math.round(Math.cos(a + .65) * i), face.d);
      }
      rect(22, 14, 3, 3, face.l);
    },
    misplacedBook(g, f, rect) {
      const x = [7, 10, 16, 25, 29, 30][f];
      const y = [12, 10, 7, 6, 9, 12][f];
      for (const rail of [8, 30]) {
        rect(rail, 25, 10, 1, M.brass.d);
        rect(rail + 2, 26, 6, 2, '#322536');
      }
      shade(g, ['.IIIIIII.', 'IIPPPPPII', 'IIPPPPPII', 'IIPPPPPII', 'IIPPPPPII', '.IIIIIII.'], { I: M.iron, P: M.violet }, 37 - x, 22 - y);
      shade(g, ['.BBBBBBBBB.', 'BBPPPPPPPBB', 'BBPPPVPPPBB', 'BBPPV+VPPBB', 'BBPPPVPPPBB', 'BBPPPPPPPBB', '.BBBBBBBBB.'],
        { B: M.brass, P: M.violet, V: M.bone }, x, y);
      rect(x + 4, y + 7, 4, 2, M.paper.l);
    },
    clearedAisle(g, f, rect) {
      for (let y = 4; y <= 29; y++) {
        const offset = Math.floor((y - 3) / 2);
        const seam = y === 12 || y === 17 || y === 23 || y === 29;
        rect(22 - offset, y, 4 + offset * 2, 1, seam ? '#776573' : '#322a37');
        rect(20 - offset, y, 2, 1, '#42303b');
        rect(26 + offset, y, 2, 1, '#533d46');
      }
      const x = [10, 13, 20, 29, 34, 36][f];
      for (let i = 0; i < 14; i++) put(g, x + Math.floor(i / 3), 23 - i, i % 4 === 0 ? M.brass.l : M.oak.h);
      shade(g, ['..OOO..', '.BBBBB.', 'BBBBBBB', 'B.B.B.B'], { O: M.oak, B: M.brass }, x - 3, 21);
      for (let i = 0; i < 7; i++) put(g, x - i, 24 - (i + f) % 5, i % 2 ? M.paper.d : M.slate.h);
    },
    quietMind(g, f, rect) {
      const lid = [6, 5, 4, 2, 1, 0][f];
      for (let x = 6; x <= 41; x++) {
        const h = Math.floor((18 - Math.abs(x - 23)) * lid / 18);
        if (h > 0) {
          rect(x, 15 - h, 1, 1 + h * 2, M.bone.m);
          put(g, x, 15 + h, M.brass.d);
        }
        put(g, x, 15 - h, M.violet.l);
      }
      for (let y = -lid + 1; y < lid; y++) rect(22, 15 + y, 3, 1, M.violet.o);
      for (const [x, y] of [[14, 10], [20, 7], [27, 7], [34, 10], [19, 21], [31, 20]].slice(f)) {
        put(g, x, y, M.bone.h);
        put(g, x - 1, y, M.violet.d);
      }
    },
    trueName(g, f, rect) {
      shade(g, ['.PPPPPPPPPPPPPPPPPPPP.', 'PPPPPPPPPPPPPPPPPPPPPP', 'PPPPPPPPPPPPPPPPPPPPPP',
        'PPPPPPPPPPPPPPPPPPPPPP', 'PPPPPPPPPPPPPPPPPPPPPP', 'PPPPPPPPPPPPPPPPPPPPPP',
        'PPPPPPPPPPPPPPPPPPPPPP', '.PPPPPPPPPPPPPPPPPPPP.'], { P: M.paper }, 12, 11);
      const glyphs = [['X.X', '.X.', 'X.X'], ['XXX', '.X.', '.X.'], ['.X.', 'X.X', 'XXX'], ['XX.', 'X.X', 'XX.']];
      glyphs.slice(0, f).forEach((rows, i) => shade(g, rows, { X: M.violet.d }, 15 + 4 * i, 13));
      if (f < 5) {
        const x = 16 + f * 4;
        shade(g, ['...HH..', '..HHH..', '.HHH...', 'HH.....', 'H......'], { H: M.bone }, x, 7 + f % 2);
      }
      if (f > 3) {
        rect(28, 17, 4, 4, M.blood.m);
        rect(29, 17, 1, 2, M.blood.h);
      }
    },
    exchangedFaces(g, f) {
      const x = [7, 10, 16, 24, 29, 31][f];
      const mask = ['.XXXXXX.', 'XXXXXXXX', 'X..XX..X', 'XXXXXXXX', '.XXXXXX.', '..X..X..', '...XX...'];
      shade(g, mask, { X: M.bone }, 38 - x, 10 + Math.floor(f / 2));
      shade(g, mask, { X: M.violet }, x, 18 - Math.floor(f / 2));
      for (let i = 0; i < 4; i++) {
        put(g, 12 + 4 * i + f, 8 - i % 2, M.brass.m);
        put(g, 35 - 4 * i - f, 24 + i % 2, M.violet.l);
      }
    },
  })) {
    const width = 48, height = 32, frames = 6, sheet = grid(width * frames, height);
    for (let f = 0; f < frames; f++) {
      const g = grid(width, height);
      const rect = (x, y, w, h, color) => {
        for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) put(g, xx, yy, color);
      };
      rect(0, 0, width, height, '#221729');
      rect(1, 1, width - 2, height - 2, '#614449');
      rect(2, 2, width - 4, height - 4, '#211728');
      for (let y = 2; y < height - 2; y++) for (let x = 2; x < width - 2; x++) {
        if (hash(x, y, 91) < .18) put(g, x, y, x + y < 39 ? '#3d2b3f' : '#2c2134');
      }
      draw(g, f, rect);
      for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) put(sheet, f * width + x, y, get(g, x, y));
    }
    I['rite-' + id] = sheet;
  }

  // The witness signs in iron-gall ink. The wax looks back once the signature is complete.
  I['witness-page'] = (() => {
    const w = 48, h = 32, sheet = grid(w * 6, h);
    for (let f = 0; f < 6; f++) {
      const g = grid(w, h);
      const rect = (x, y, wide, tall, color) => {
        for (let yy = y; yy < y + tall; yy++) for (let xx = x; xx < x + wide; xx++) put(g, xx, yy, color);
      };
      rect(0, 0, w, h, M.violet.o);
      rect(1, 1, w - 2, h - 2, M.oak.l);
      rect(2, 2, w - 4, h - 4, M.oak.d);
      rect(10, 5, 29, 23, M.oak.o);
      for (let y = 4; y < 27; y++) for (let x = 8; x < 37; x++) {
        put(g, x, y, x === 8 || y === 4 ? M.paper.h : hash(x, y, 24) < .19 ? M.paper.d : M.paper.m);
      }
      rect(12, 8, 20, 1, M.paper.d);
      rect(12, 11, 16, 1, M.paper.d);
      for (let i = 0; i <= f * 3; i++) put(g, 12 + i, 17 - [0, 2, 1, 0, 3][i % 5], M.violet.d);
      if (f < 5) {
        shade(g, ['....HH.', '...HHH.', '..HHH..', '.HHH...', '.HH....', 'H......'],
          { H: M.iron }, 12 + f * 3, 12);
      }
      shade(g, ['.VVVV.', 'VVVVVV', 'VVVVVV', 'VVVVVV', '.VVVV.'], { V: M.blood }, 29, 20);
      if (f >= 4) rect(30, 22, 4, 1, M.bone.h);
      if (f === 5) put(g, 32, 22, M.violet.o);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) put(sheet, f * w + x, y, get(g, x, y));
    }
    return sheet;
  })();
  I['witness-pin'] = shade(grid(7, 7), ['..VVV..', '.VVVVV.', 'VVHHHVV', 'VVHYHVV', 'VVHHHVV', '.VVVVV.', '..VVV..'],
    { V: M.violet, H: M.brass, Y: M.violet.o }, 0, 0);

  // Animated prints on the pact cards. Each moves a step at the same scale as a tile on the board.
  for (const id of ['hungryShelf', 'longTable', 'borrowedHours']) {
    const width = 48, height = 40, frames = 6, sheet = grid(width * frames, height);
    const oak = { o: '#100811', h: '#c2955e', l: '#805638', m: '#4d2e29', d: '#281921' };
    const brass = { o: '#251722', h: '#e8c978', l: '#b78c51', m: '#85583f', d: '#4d3234' };
    const bone = { o: '#311e2c', h: '#f0d5a1', l: '#c5a477', m: '#906f62', d: '#594151' };
    const violet = { o: '#170c1c', h: '#c7a2c9', l: '#9e6da7', m: '#6e467d', d: '#3e2950' };
    for (let tick = 0; tick < frames; tick++) {
      const g = grid(width, height);
      const bar = (x, y, w, h, c) => {
        for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) put(g, xx, yy, c);
      };
      for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
        const f = hash(x, y, 69), tile = Math.floor(x / 7 + y / 8);
        const floor = y > 31;
        let c = tile % 4 === 0 ? '#1d1424' : '#191222';
        if (f < .15) c = floor ? '#443037' : '#2b1b2c';
        if (floor && (y === 32 || (x + 2 * y) % 17 === 0)) c = '#2b222b';
        if (f > .96 && (x * 5 + y + tick) % 7 === 0) c = '#695062';
        put(g, x, y, c);
      }
      if (id === 'hungryShelf') {
        bar(7, 5, 35, 29, '#100a13');
        bar(7, 5, 2, 31, '#674435');
        bar(39, 6, 3, 29, '#38252a');
        bar(7, 5, 35, 2, '#8c6246');
        for (const y of [14, 24, 33]) {
          bar(7, y, 35, 2, y === 24 ? '#aa7860' : '#654333');
          bar(8, y + 1, 33, 1, '#3c232b');
        }
        for (const [i, x] of [10, 13, 16, 19, 23, 26, 30, 34, 36].entries()) {
          const height = 3 + i % 4, y = 14 - height;
          bar(x, y, 2, height, ['#895748', '#b59557', '#573765', '#65433d'][i % 4]);
          bar(x, y + 1, 1, 1, '#c49c72');
        }
        const gap = [1, 4, 7, 6, 3, 0][tick];
        // The shelf breathes as it pulls a tiny vellum volume into its teeth.
        bar(12, 24 - gap, 26, gap + 5, '#130913');
        bar(13, 23 - gap, 24, 2, '#6b3e54');
        bar(13, 28, 24, 3, '#62384d');
        for (const x of [15, 19, 24, 29, 34]) {
          bar(x, 25 - gap, 2, Math.min(3, gap + 1), '#c2a17a');
          if (gap > 2) bar(x + 1, 27, 1, 2, '#a97e6f');
        }
        const bookX = [5, 8, 12, 16, 23, 29][tick];
        if (tick < 5) {
          bar(bookX, 22, 6, 3, '#cbad79');
          bar(bookX, 22, 6, 1, '#eed398');
          bar(bookX, 24, 6, 1, '#733c63');
        }
        bar(21, 18 - Math.floor(gap / 3), 5, 1, '#a96e88');
        if (tick !== 5) bar(23, 18 - Math.floor(gap / 3), 1, 1, '#eed19f');
      } else if (id === 'longTable') {
        const chair = ['.BBB.', 'BB.BB', 'BB.BB', 'BB.BB', 'BBBBB', '.BBB.', '.B.B.', '.B.B.'];
        for (const [i, x] of [9, 20, 32].entries()) {
          shade(g, chair, { B: oak }, x, 14 + i % 2);
          if (i < tick - 1 || tick === 5) {
            const apparition = ['..VVV..', '.VVVVV.', '.VVV.V.', 'VVV..VV', 'VVVVVVV', 'VVVVVVV', '.VV.VV.'];
            shade(g, apparition, { V: violet }, x - 1, 8 + (tick + i) % 2);
            if (tick === 4) bar(x + 3, 11, 1, 1, '#edcdd9');
          }
        }
        shade(g, ['....OOOOOOOOOOOOOOOOOOOOOOOO....', '..OOOOOOOOOOOOOOOOOOOOOOOOOOOO..', 'OOOOOOOOOOOOOOOOOOOOOOOOOOOOOOOO',
          'OOOOOOOOOOOOOOOOOOOOOOOOOOOOOOOO', 'OOOOOOOOOOOOOOOOOOOOOOOOOOOOOOOO', '.OOOOOOOOOOOOOOOOOOOOOOOOOOOOOO.'], { O: oak }, 8, 23);
        bar(12, 28, 3, 7, '#694331');
        bar(34, 28, 3, 7, '#4e302a');
        for (const [i, x] of [15, 24, 32].entries()) {
          if (i > tick) continue;
          bar(x - 2, 24, 5, 1, '#e3c088');
          bar(x - 1, 25, 3, 1, '#aa7c58');
        }
        bar(22, 21, 2, 4, '#d2b785');
        bar(22 + tick % 2, 19 - tick % 3, 1, 2 + tick % 3, '#ffca77');
      } else {
        // No clock hands. The last grains lift off the lower bowl just before the glass turns over.
        const offset = [0, 0, 1, 2, 1, 0][tick];
        shade(g, ['..BBBBBBBBBBBBBB..', 'BBBBBBBBBBBBBBBBBB', 'BBBBBBBBBBBBBBBBBB'], { B: brass }, 15, 5 + offset);
        shade(g, ['BBBBBBBBBBBBBBBBBB', 'BBBBBBBBBBBBBBBBBB', '..BBBBBBBBBBBBBB..'], { B: brass }, 15, 32 + offset);
        const profile = [7, 7, 6, 6, 5, 4, 3, 2, 1, 0, 0, 1, 2, 3, 4, 5, 6, 6, 7, 7];
        for (const [i, n] of profile.entries()) {
          const y = 10 + i + offset;
          bar(23 - n, y, 2 * n + 3, 1, '#2c223b');
          put(g, 22 - n, y, i % 4 ? '#927385' : '#caac9d');
          put(g, 25 + n, y, '#4e385c');
        }
        for (let i = 0; i < 6; i++) {
          const y = 13 + (i * 4 + 20 - tick * 2) % 18 + offset;
          put(g, 23 + (i + tick) % 3, y, i % 2 ? '#d8a85c' : '#efcf8a');
        }
        bar(18, 11 + offset, 13, 1, '#77597c');
        bar(21, 12 + offset, 8, 1, '#af8655');
        bar(23, 13 + offset, 5, 1, '#c5a173');
        if (tick < 5) bar(19, 29 + offset, 11, 1, '#997352');
        put(g, 13 + tick, 21 - tick, '#bc9398');
        put(g, 34 - tick, 19 + tick, '#ad88b0');
      }
      for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) put(sheet, tick * width + x, y, g.px[y * width + x]);
    }
    I['pact-' + id] = sheet;
  }

  // The chained lectern behind the grille. Six discrete frames turn a leaf, tip the chain and stutter the flames.
  I['reading-lectern'] = (() => {
    const width = 136, height = 62, frames = 6, strip = grid(width * frames, height);
    const paper = { o: '#594332', h: '#fff0c2', l: '#e3c583', m: '#bc945b', d: '#785139' };
    const iron = { o: '#100d16', h: '#8a6674', l: '#634857', m: '#402f40', d: '#261e2b' };
    const wood = { o: '#160d13', h: '#c99658', l: '#88603b', m: '#62412e', d: '#34232a' };
    for (let frameIndex = 0; frameIndex < frames; frameIndex++) {
      const g = grid(width, height);
      const rect = (x, y, w, h, color) => {
        for (let dy = 0; dy < h; dy++) for (let dx = 0; dx < w; dx++) put(g, x + dx, y + dy, color);
      };
      // Lit edges alternate with the dark grain of the shelves behind the iron.
      for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
        const bx = (x + (Math.floor(y / 9) % 2 ? 7 : 0)) % 14;
        const mortar = y % 9 === 8 || bx === 13;
        const lamp = Math.min(Math.abs(x - 29), Math.abs(x - 103)) + Math.abs(y - 24);
        const fleck = hash(x, y, 61);
        let color = mortar ? '#0d0b14' : fleck < .19 ? '#272034' : '#211a2a';
        if (!mortar && y % 9 === 0) color = '#302538';
        if (!mortar && lamp < 26 && fleck < .46) color = y % 9 === 0 ? '#574036' : '#3b2b2d';
        put(g, x, y, color);
      }
      for (let x = 7; x < width; x += 13) {
        rect(x + 4, 2, 3, 51, '#130e1a');
        rect(x, 0, 3, 54, iron.d);
        rect(x, 0, 1, 54, '#685364');
      }
      for (const y of [4, 49]) {
        rect(0, y, width, 4, iron.m);
        rect(0, y, width, 1, iron.l);
        rect(0, y + 3, width, 1, iron.o);
        for (let x = 8; x < width; x += 13) rect(x, y + 1, 1, 1, '#b39382');
      }
      rect(0, 54, width, 8, '#18111a');
      rect(0, 55, width, 1, '#4b343a');
      for (let x = 6; x < width; x += 17) rect(x, 56, 1, 6, '#2a2029');

      // When the leaf lifts, a shape leans out of the shelf behind it and opens one wrong-shaped eye.
      const reach = [0, 2, 5, 8, 5, 1][frameIndex];
      for (let i = 0; i < reach + 8; i++) {
        const x = 44 + i, y = 36 - Math.round(Math.sin(i / 4) * 6) - Math.floor(reach / 3);
        rect(x, y, 5, 3, '#0e0915');
        put(g, x, y, '#392440');
        if (i % 4 === 0) put(g, x + 2, y, '#67475a');
      }
      if (frameIndex === 2 || frameIndex === 3 || frameIndex === 4) {
        rect(48, 22 - reach, 8, 3, '#28162f');
        rect(49, 23 - reach, 6, 1, '#d3a4a0');
        rect(51, 22 - reach, 1, 3, '#1d1423');
      }

      // Oak lectern, iron chain and its brass lock.
      rect(54, 55, 38, 4, '#0c0912');
      shade(g, ['...WWWW...', '..WWWWWW..', '..WWWWWW..', '...WWWW...', '...WWWW...', '...WWWW...',
        '...WWWW...', '...WWWW...', '...WWWW...', '...WWWW...', '...WWWW...', '..WWWWWW..',
        '.WWWWWWWW.', 'WWWWWWWWWW'], { W: wood }, 62, 39);
      rect(65, 44, 1, 6, '#a67d4a');
      shade(g, ['....WWWWWWWWWWWWWWW....', '..WWWWWWWWWWWWWWWWWWW..', '.WWWWWWWWWWWWWWWWWWWWW.',
        'WWWWWWWWWWWWWWWWWWWWWWW', 'WWWWWWWWWWWWWWWWWWWWWWW', '.....WWWWWWWWWWWWW.....'], { W: wood }, 55, 34);
      shade(g, ['..PPPPPPPP......PPPPPPPP..', '.PPPPPPPPPPP..PPPPPPPPPPP.', '.PPPPPPPPPPPPPPPPPPPPPPPP.',
        'PPPPPPPPPPPPPPPPPPPPPPPPPP', 'PPPPPPPPPPPPPPPPPPPPPPPPPP', 'PPPPPPPPPPPPPPPPPPPPPPPPPP',
        'PPPPPPPPPPPPPPPPPPPPPPPPPP', '.PPPPPPPPPPPPPPPPPPPPPPPP.'], { P: paper }, 53, 26);
      for (let i = 0; i < 4; i++) {
        rect(57, 28 + i * 2, 6 + i % 2, 1, '#85664e');
        rect(69, 28 + i * 2, 5 + i % 3, 1, '#85664e');
      }
      rect(65, 29, 1, 7, '#7a5146');
      const leafHeight = [0, 1, 4, 7, 3, 0][frameIndex];
      for (let x = 0; x < 10 && leafHeight; x++) {
        const y = 31 - Math.round(x * leafHeight / 9);
        rect(65 + x, y, 1, 2, x > 5 ? '#fae0a0' : '#eac481');
      }
      for (let i = 0; i < 7; i++) {
        const x = 76 + i * 2, y = 29 + i * 2 + ([2, 3].includes(frameIndex) && i > 3 ? -1 : 0);
        rect(x, y, 3, 2, '#3b2938');
        rect(x + 1, y, 1, 1, '#b59a8a');
      }
      rect(88, 42, 6, 5, '#180f16');
      rect(88, 41, 5, 4, '#967343');
      rect(88, 41, 5, 1, '#d7a761');
      rect(91, 43, 1, 2, '#332035');

      for (const [x, y, phase] of [[29, 26, 0], [103, 31, 2]]) {
        rect(x - 4, y + 17, 9, 2, '#160f17');
        rect(x - 2, y + 7, 5, 11, '#79543c');
        rect(x - 2, y + 7, 2, 10, '#d8b77d');
        rect(x + 1, y + 9, 1, 5, '#aa8451');
        const tip = [4, 2, 3, 1, 3, 2][(frameIndex + phase) % frames];
        rect(x, y + tip, 1, 7 - tip, '#f2a93b');
        rect(x - 1, y + 5, 3, 2, '#e98b39');
        rect(x, y + 5, 1, 1, '#fff0c2');
      }
      for (let i = 0; i < 10; i++) {
        const x = 17 + (i * 41 + frameIndex) % 105;
        const y = 10 + (i * 23 + 30 - frameIndex) % 42;
        if ((i + frameIndex) % 3) put(g, x, y, i % 3 ? '#9c735d' : '#654559');
      }
      for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) put(strip, frameIndex * width + x, y, g.px[y * width + x]);
    }
    return strip;
  })();

  /* The title: the service stair under the circulation desk, seen through its stone arch. Something waits
   * on the stair. Two candles; frame 0-2 move the flames, frame 3 is the thing blinking. */
  function titleScene(f) {
    const W = 176, H = 108, g = grid(W, H), cx = 88, ay = 46, r0 = 28, r1 = 37;
    const bay = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]];
    const lights = [[cx - 58, H - 36], [cx + 58, H - 36]];
    const flick = [0, 1, 2, 0][f] || 0;
    const lit = (x, y) => {
      let v = 0;
      for (const [lx, ly] of lights) { const d = Math.hypot(x - lx, (y - ly) * 1.3); v = Math.max(v, 1 - d / (30 + flick)); }
      return v;
    };
    const dith = (x, y, v) => bay[y & 3][x & 3] / 16 < v;
    // The wall: courses of stone.
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const row = Math.floor(y / 8), off = row % 2 ? 7 : 0, bx = Math.floor((x + off) / 14);
      const mortar = y % 8 === 7 || (x + off) % 14 === 13;
      const v = hash(bx, row, 41);
      let c = mortar ? '#060509' : v < 0.3 ? '#16141d' : v < 0.7 ? '#1a1722' : '#1d1a26';
      if (!mortar && y % 8 === 0) c = '#24212e';
      if (!mortar && (x + off) % 14 === 0) c = c === '#24212e' ? c : '#211e2a';
      const L = lit(x, y);
      if (L > 0 && dith(x, y, L * 0.8)) c = mortar ? '#120c0a' : y % 8 === 0 ? '#4a372b' : '#2e231d';
      // The masonry breaks off, block by block, toward the edges of the picture.
      const ex = Math.abs((x + off) - (Math.floor((x + off) / 14) * 14 + 7) - off + off) ;
      const bcx = Math.floor((x + off) / 14) * 14 + 7 - off, bcy = row * 8 + 4;
      const far = Math.max(Math.abs(bcx - cx) / (W / 2), bcy < H / 2 ? (H / 2 - bcy) / (H / 2) * 0.9 : 0);
      if (far + hash(bx, row, 53) * 0.35 > 0.98 && ex >= 0) c = null;
      put(g, x, y, c);
    }
    // The opening, and the stair going down into it.
    const inside = (x, y) => (y >= ay && Math.abs(x - cx) < r0) || (y < ay && Math.hypot(x - cx, y - ay) < r0);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (inside(x, y)) put(g, x, y, '#030206');
    let y = H - 1;
    const hs = [9, 8, 7, 6, 5, 4, 4, 3, 3, 2, 2];
    hs.forEach((h, i) => {
      const t = i / hs.length, half = Math.round(r0 - 1 - 13 * t);
      const tread = ['#3d3650', '#332d44', '#2a2539', '#231f30', '#1c1927', '#17141f', '#121019', '#0f0d15', '#0c0a11', '#09080d', '#07060a'][i];
      const riser = ['#1d1a27', '#191622', '#15131d', '#121019', '#0f0d15', '#0c0a11', '#0a090e', '#08070c', '#07060a', '#050408', '#040307'][i];
      for (let k = 0; k < h; k++) for (let x = cx - half; x <= cx + half; x++) {
        if (!inside(x, y - k)) continue;
        put(g, x, y - k, k === h - 1 ? tread : k === h - 2 && i < 4 ? riser : riser);
      }
      // The step's lit nose.
      for (let x = cx - half; x <= cx + half; x++) if (inside(x, y - h + 1) && dith(x, y, 0.9 - t)) put(g, x, y - h + 1, i < 3 ? '#4b4559' : tread);
      y -= h;
    });
    // Something on the stair.
    const fig = FD.Sprites && FD.Sprites.resolve(f === 3 ? 'e_hidden@2' : 'e_hidden');
    if (fig) for (let yy = 0; yy < fig.h; yy++) for (let xx = 0; xx < fig.w; xx++) {
      const c = fig.px[yy][xx];
      if (c) put(g, cx - 16 + xx, y - fig.h + 6 + yy, c);
    }
    // The arch: a ring of voussoirs, and a keystone with an eye cut in it.
    for (let yy = 0; yy < H; yy++) for (let x = 0; x < W; x++) {
      const d = yy < ay ? Math.hypot(x - cx, yy - ay) : Math.abs(x - cx);
      if (d < r0 || d >= r1) continue;
      const ang = yy < ay ? Math.atan2(yy - ay, x - cx) : 0, seg = yy < ay ? Math.floor((ang + Math.PI) / (Math.PI / 9)) : Math.floor((yy - ay) / 10) + 100 * Math.sign(x - cx);
      const edgeIn = d < r0 + 1, edgeOut = d >= r1 - 1;
      const seam = yy < ay ? Math.abs(((ang + Math.PI) / (Math.PI / 9)) % 1) < 0.08 : (yy - ay) % 10 === 9;
      let c = hash(seg, 3, 43) < 0.5 ? '#2a2636' : '#302b3d';
      if (seam) c = '#07060b';
      else if (edgeIn) c = '#0a090e';
      else if (edgeOut) c = '#07060b';
      else if ((yy < ay && yy - ay < -(d * 0.7)) || (yy >= ay && x < cx)) c = hash(seg, 5, 47) < 0.5 ? '#3d3750' : '#423b55';
      const L = lit(x, yy);
      if (L > 0 && !seam && dith(x, yy, L * 0.8)) c = '#54403a';
      put(g, x, yy, c);
    }
    shade(g, ['.KKKKK.', 'KKKKKKK', 'KK+++KK', 'K+K+K+K', 'KK+++KK', 'KKKKKKK', '.KKKKK.'], { K: { o: '#07060b', d: '#24212e', m: '#3d3750', l: '#4b4559', h: '#5f5870' } }, cx - 3, ay - r1 - 3, { base: { o: '#07060b' } });
    put(g, cx, ay - r1, f === 3 ? '#07060b' : '#8fc26a');
    // Two candles on stone brackets, their flames moving.
    for (const [lx, ly] of lights) {
      shade(g, ['SSSSSSSSS', '.SSSSSSS.', '..SSSSS..', '...SSS...'], { S: { o: '#07060b', d: '#2a2636', m: '#3d3750', l: '#5f5870', h: '#7a7090' } }, lx - 4, ly + 9);
      shade(g, ['WWW', 'WWW', 'WWW', 'WWW', 'WWW', 'WWW', 'WWW'], { W: { o: '#2a1f17', d: '#a08f6a', m: '#d8cba6', l: '#e8dfc6', h: '#f6efd9' } }, lx - 1, ly + 2);
      put(g, lx, ly + 1, '#2a1f17');
      const fl = [['.f.', 'fFf', 'fFf', '.F.'], ['f..', '.fF', 'fFf', '.F.'], ['..f', 'Ff.', 'fFf', '.F.'], ['.f.', 'fFf', 'fFf', '.F.']][f];
      fl.forEach((row, j) => [...row].forEach((ch, i) => { if (ch !== '.') put(g, lx - 1 + i, ly - 4 + j, ch === 'F' ? '#fff1b8' : '#f2a93b'); }));
    }
    return g;
  }
  for (let f = 0; f < 4; f++) I['title-' + f] = titleScene(f);

  /* A sparkle on a rare card: eight frames of 11x11 in a row (three empty, so it rests, then it grows to a four-point
   * star and shrinks), each shape ringed in the rarity's darkest colour so it reads on light paper. The CSS steps
   * through them; each sparkle on a card starts at its own frame. */
  function sparkSheet(m) {
    const g = grid(88, 11), W = '#ffffff';
    const star = (f, arm, core) => {
      const cx = f * 11 + 5, cy = 5, pts = [];
      for (let k = -arm; k <= arm; k++) { pts.push([cx + k, cy, Math.abs(k) <= core ? W : Math.abs(k) === arm ? m.l : m.h]); pts.push([cx, cy + k, Math.abs(k) <= core ? W : Math.abs(k) === arm ? m.l : m.h]); }
      if (arm >= 3) for (const [dx, dy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) pts.push([cx + dx, cy + dy, m.h]);
      for (const [x, y] of pts) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        if (!pts.some(q => q[0] === x + dx && q[1] === y + dy) && g.px[(y + dy) * g.w + x + dx] == null) put(g, x + dx, y + dy, m.o);
      }
      for (const [x, y, c] of pts) put(g, x, y, c);
    };
    star(3, 1, 0); star(4, 2, 0); star(5, 4, 1); star(6, 2, 1); star(7, 1, 0);
    return g;
  }
  I['spark-rare'] = sparkSheet(M.violet);
  I['spark-legendary'] = sparkSheet(M.amber);

  /* Gratification: the particles over the board (js/ui.js draws them on one canvas, a canvas pixel to a skin pixel).
   * Each is a row of frames of f x f; the shapes are lit from the top left by shade() and outlined, so they read on the
   * stone and on the pieces alike. pt-scrap: a scrap of a catalogue card tumbling (a line of ink on it, its back darker);
   * pt-ink: three flecks of ink, wet at the top left; pt-brass: a brass spark shrinking to a point; pt-dust: a puff of
   * dust spreading and thinning; pt-mote: a violet mote twinkling; pt-page: a torn page of the horrors' book, ruled,
   * tumbling. */
  function partSheet(f, frames, mats, outline) {
    const g = grid(f * frames.length, f);
    frames.forEach((rows, i) => {
      const h = rows.length, w = rows[0].length, edge = '.'.repeat(w + 2);
      // A blank pixel all round, so shade() outlines the shape on every side.
      const padded = [edge, ...rows.map(r => '.' + r + '.'), edge];
      shade(g, padded, mats, i * f + Math.floor((f - w) / 2) - 1, Math.floor((f - h) / 2) - 1, outline === false ? { outline: false } : undefined);
    });
    return g;
  }
  // The end card's accolades: a small brass pip before each line.
  I['grat-pip'] = (() => { const g = grid(5, 5); shade(g, ['.....', '..B..', '.BBB.', '..B..', '.....'], { B: M.brass }, 0, 0); return g; })();
  const BACK = { o: M.paper.o, d: '#7c6a48', m: '#a08e66', l: '#bfb18b', h: '#cfc19b' };
  const INK = { o: '#07060b', d: '#0d0a12', m: '#1c1426', l: '#2e2240', h: '#6a5a88' };
  I['pt-scrap'] = partSheet(6, [
    ['PPP.', 'PkkP', 'PPPP', '.PP.'],
    ['.PP', 'PkP', 'PPP', '.P.'],
    ['PPPP'],
    ['.BB', 'BBB', 'BB.'],
  ], { P: M.paper, B: BACK, k: '#5a4a3a' });
  I['pt-ink'] = partSheet(4, [['KK', 'KK'], ['K'], ['KK', '.K']], { K: INK });
  I['pt-brass'] = partSheet(7, [
    ['..B..', '.BBB.', 'BBwBB', '.BBB.', '..B..'],
    ['.B.', 'BwB', '.B.'],
    ['B.', '.B'],
    ['B'],
  ], { B: M.brass, w: '#fffbe8' });
  const DUST = { o: '#2a2530', d: '#5c5466', m: '#857b6c', l: '#a39887', h: '#c2b597' };
  I['pt-dust'] = partSheet(7, [
    ['.DD.', 'DDDD', '.DD.'],
    ['.DDD.', 'DDDDD', 'DDDDD', '.DDD.'],
    ['.D.D.', 'D...D', '.D.D.', 'D...D'],
    ['D...D', '.....', '..D..'],
  ], { D: DUST }, false);
  I['pt-mote'] = partSheet(5, [['V'], ['.V.', 'VhV', '.V.'], ['.V.', 'V.V', '.V.'], ['h']], { V: M.violet, h: M.violet.h });
  I['pt-page'] = partSheet(11, [
    ['PPPPPPPP.', 'PkkkkkPPP', 'PPPPPPPPP', 'PkkkkPPPP', 'PPPPPPPPP', 'PkkkkkkPP', 'PPPPPPPPP', 'PkkkPPPP.', 'PPPP.PP..'],
    ['PPPPP', 'PkkkP', 'PPPPP', 'PkkPP', 'PPPPP', 'PkkkP', 'PPPPP', 'PkPP.', 'PP.P.'],
    ['PPPPPPPPP'],
    ['BBBBB', 'BBBBB', 'BBBBB', 'BBBBB', 'BBBBB', 'BBBBB', 'BBBB.', 'BB.B.'],
  ], { P: M.paper, B: BACK, k: '#7c6a48' });
  // Over a count too large to print (above 999), a one-pixel bar over the digits: "x999 and more". Brass, lit at its left.
  I['count-over'] = (() => {
    const g = grid(12, 1);
    for (let x = 0; x < 12; x++) put(g, x, 0, x < 2 ? '#f0d98c' : '#c89c48');
    return g;
  })();
  // The shine that crosses a legendary card's ribbon: a slanted bar of light, hard-edged.
  I['shine'] = (() => {
    const g = grid(8, 12);
    for (let y = 0; y < 12; y++) for (let x = 0; x < 8; x++) {
      const d = x + Math.floor(y / 2);
      if (d >= 5 && d <= 7) put(g, x, y, '#fff6d6');
      else if (d === 4 || d === 8) put(g, x, y, '#ffd27a');
    }
    return g;
  })();

  // The horrors weigh their move (docs/AI.md 3.12): a still hourglass, all its sand still above, beside the status
  // while a long thought runs. It does not move. Iron caps lit from the top left, a dark glass, the horrors' violet sand
  // (the turn's own hourglass, i_turn, is brass with its sand running).
  I['think'] = (() => {
    const g = grid(10, 12);
    shade(g, ['IIIIIIII', '.gssssg.', '.gssssg.', '..gssg..', '...gg...', '...gg...', '..g..g..', '.g....g.', '.g....g.', 'IIIIIIII'],
      { I: { o: '#07060b', d: '#433b52', m: '#655b75', l: '#857b95', h: '#a59bb5' }, g: '#857b95', s: '#a04fae' }, 1, 1);
    for (const [x, y] of [[3, 2], [4, 2], [3, 3]]) put(g, x, y, '#e0a0e8');   // the light on the sand
    return g;
  })();

  /* The combat rules on the board (docs/COMBAT.md). The Forbidden Manuscript: a violet book sealed in red wax, then
   * lying open once read. A passage of the Shifting Shelves: a brass arch, in blood the round before it changes.
   * Pressure's pips beside the turn: lit blood, unlit iron. A piece that has taken its action this turn: a brass tick. */
  I['mk-manuscript'] = (() => {
    const g = grid(13, 14);
    shade(g, ['.CCCCCCCCC.', 'CCCCCCCCCCP', 'CCCCCCCCCCP', 'CCCCRRRCCCP', 'CCCRRRRRCCP', 'CCCRRRRRCCP', 'CCCRRRRRCCP', 'CCCCRRRCCCP',
      'CCCCCCCCCCP', 'CCCCCCCCCCP', '.CCCCCCCCCP', '..PPPPPPPP.'], { C: M.violet, R: M.blood, P: M.bone }, 1, 1);
    for (const [x, y] of [[5, 5], [6, 5], [5, 6]]) put(g, x, y, M.blood.h);   // the light on the wax
    for (let y = 2; y < 11; y++) put(g, 2, y, M.violet.l);                     // the spine's edge
    return g;
  })();
  I['mk-manuscript-read'] = (() => {
    const g = grid(16, 11);
    shade(g, ['.PPPPP..PPPPP.', 'PPPPPPPPPPPPPP', 'PPPPPPPPPPPPPP', 'PPPPPPPPPPPPPP', 'PPPPPPPPPPPPPP', 'PPPPPPPPPPPPPP', 'PPPPPPPPPPPPPP',
      'CCCCCCCCCCCCCC'], { P: M.paper, C: M.violet }, 1, 1);
    for (const [x0, y, n] of [[3, 3, 4], [3, 5, 3], [10, 3, 3], [9, 5, 4]]) for (let k = 0; k < n; k++) put(g, x0 + k, y, '#6b5a44');   // the ink
    for (let y = 2; y < 8; y++) put(g, 8, y, M.paper.d);   // the fold
    return g;
  })();
  const arch = m => { const g = grid(13, 12); shade(g, ['...BBBBB...', '..BBBBBBB..', '.BBB...BBB.', '.BB.....BB.', 'BB.......BB', 'BB.......BB', 'BB.......BB', 'BB.......BB', 'BB.......BB', 'BBB.....BBB'], { B: m }, 1, 1); return g; };
  I['mk-passage'] = arch(M.brass);
  I['mk-passage-warn'] = arch(M.blood);
  for (const [k, m] of [['on', M.blood], ['off', M.iron]]) {
    I['pip-' + k] = (() => { const g = grid(8, 7); shade(g, ['.GGGG.', 'GGGGGG', 'GGGGGG', 'GGGGGG', '.GGGG.'], { G: m }, 1, 1); return g; })();
  }
  /* The turn's two actions (owner, 7 Dec 2026), on the turn plate, the horrors' trail and the report: the maneuver a
   * stride (an arrow), the tactical action a blade; an extra move a small plus; go again a double chevron (another
   * turn's two actions, docs/ENGINE_REWORK.md). Lit in the side's colour on a dark slot
   * (-you brass, -foe violet), in ink on a brass tag (-ink) and in bone on a violet one (-lit). */
  const SLOT_ART = {
    m: ['....B...', '....BB..', 'BBBBBBB.', 'BBBBBBBB', 'BBBBBBB.', '....BB..', '....B...'],
    t: ['......BB', '.....BBB', '....BBB.', '.B.BBB..', '..BBB...', '..BB....', '.B..B...', 'B.......'],
    x: ['..BB..', '..BB..', 'BBBBBB', 'BBBBBB', '..BB..', '..BB..'],
    g: ['B...B...', 'BB..BB..', '.BB..BB.', '..BB..BB', '.BB..BB.', 'BB..BB..', 'B...B...'],
  };
  const SLOT_INK = { o: '#07060b', d: '#1a1008', m: '#2a1a0c', l: '#3a2614', h: '#4a3218' };
  for (const [k, rows] of Object.entries(SLOT_ART)) {
    for (const [v, m] of [['you', M.brass], ['foe', M.violet], ['ink', SLOT_INK], ['lit', M.bone]]) {
      const g = grid(rows[0].length + 2, rows.length + 2);
      shade(g, rows, { B: m }, 1, 1, v === 'ink' || v === 'lit' ? { outline: false } : undefined);
      I['slot-' + k + '-' + v] = g;
    }
  }
  I['acted'] = (() => { const g = grid(10, 8); shade(g, ['.......B', '......BB', 'B....BB.', 'BB..BB..', '.BBBB...', '..BB....'], { B: M.brass }, 1, 1); return g; })();

  /* Interaction. A target's mark (Deduction help on): a diamond in the attack's colour (moss favourable, amber
   * uncertain, blood dangerous), with a bone dot when the horror is known and half of one when it is partly deduced.
   * A route's squares: small brass dots, and a brass ring where it ends. */
  const DIAMOND = ['....B....', '...BBB...', '..BBBBB..', '.BBBBBBB.', 'BBBBBBBBB', '.BBBBBBB.', '..BBBBB..', '...BBB...', '....B....'];
  for (const [o, m] of [['good', M.moss], ['warn', M.amber], ['bad', M.blood]]) {
    for (const k of ['', 'known', 'part']) {
      const g = grid(11, 11);
      shade(g, DIAMOND, { B: m }, 1, 1);
      if (k) for (let y = 4; y <= 6; y++) for (let x = 4; x <= (k === 'known' ? 6 : 5); x++) put(g, x, y, y === 4 ? M.bone.h : M.bone.l);
      if (k) for (let y = 4; y <= 6; y++) put(g, k === 'known' ? 7 : 6, y, M.bone.o);
      I['tm-' + o + (k ? '-' + k : '')] = g;
    }
  }
  I['route-dot'] = (() => { const g = grid(6, 6); shade(g, ['.BB.', 'BBBB', 'BBBB', '.BB.'], { B: M.brass }, 1, 1); return g; })();
  I['route-end'] = (() => {
    const g = grid(11, 11);
    shade(g, ['...BBB...', '.BB...BB.', '.B.....B.', 'B.......B', 'B.......B', 'B.......B', '.B.....B.', '.BB...BB.', '...BBB...'], { B: M.brass }, 1, 1);
    return g;
  })();

  /* The objectives (js/combat.js, the Breach). Each back row carries a thin rule along its outer edge, tiled across the
   * square: their back row (yours to reach) a brass rule with a lit notch every four pixels, your own back row (yours
   * to guard) an iron rule studded with blood. Both tile seamlessly (no side outline). A horror standing on your back
   * row wears a small blood swallowtail; a soldier of yours on theirs, a brass pennant on its pole. */
  function rule8(m, stud) {
    const g = grid(8, 4);
    for (let x = 0; x < 8; x++) {
      put(g, x, 0, m.o); put(g, x, 3, m.o);
      put(g, x, 1, x % 4 === 1 ? (stud ? stud.h : m.h) : m.l);
      put(g, x, 2, x % 4 === 1 ? (stud ? stud.m : m.l) : x % 4 === 2 ? m.d : m.m);
    }
    return g;
  }
  I['brc-goal'] = rule8(M.brass, null);
  I['brc-guard'] = rule8(M.iron, M.blood);
  I['brc-threat'] = (() => {
    const g = grid(9, 11);
    shade(g, ['PRRRRRR', 'PRRRRR.', 'PRRRR..', 'PRRRRR.', 'PRRRRRR', 'P......', 'P......', 'P......', 'P......'], { R: M.blood, P: M.iron }, 1, 1);
    put(g, 2, 1, M.blood.h); put(g, 3, 1, M.blood.h);   // the light on the cloth
    return g;
  })();
  I['brc-hold'] = (() => {
    const g = grid(9, 11);
    shade(g, ['PBB....', 'PBBBB..', 'PBBBBBB', 'PBBBB..', 'PBB....', 'P......', 'P......', 'P......', 'P......'], { B: M.brass, P: M.iron }, 1, 1);
    return g;
  })();
  /* Deduction help (js/ui.js bookCands): the horrors that may still be their book, outlined in violet, dashed along the
   * sides with solid corners; one frame, drawn fainter for several and full for the last one left. */
  A['vol-cand'] = (() => {
    const W = 12, g = grid(W, W), on = i => i < 4 || i > 7 || i % 4 < 2;
    // The outlines first (outside the line and inside it), then the line: lit on the top and left, darker below and right.
    for (let i = 0; i < W; i++) {
      if (!on(i)) continue;
      for (const [x, y] of [[i, 0], [0, i], [i, W - 1], [W - 1, i]]) put(g, x, y, M.violet.o);
      if (i >= 2 && i <= W - 3) for (const [x, y] of [[i, 2], [2, i], [i, W - 3], [W - 3, i]]) put(g, x, y, M.violet.o);
    }
    for (let i = 1; i < W - 1; i++) {
      if (!on(i)) continue;
      put(g, i, 1, M.violet.l); put(g, 1, i, M.violet.l);
      put(g, i, W - 2, M.violet.m); put(g, W - 2, i, M.violet.m);
    }
    for (const [x, y] of [[1, 1], [2, 1], [1, 2]]) put(g, x, y, M.violet.h);   // the top left corner catches the light
    return { g, slice: [4, 4, 4, 4], fill: false };
  })();

  // The horrors' temperaments (docs/AI.md 3.9 and 4): one glyph each, 16x16, shown beside the temperament's line in
  // Fight rules (T) and on the end card, never on the board. Hungry, a maw with its teeth bared; Patient, a stack of
  // shelved books; Cunning, a hand held palm up; Searching, a brass keyhole with lamplight through it; Mirror, a cracked pane.
  I['temper-hungry'] = (() => {
    const g = grid(16, 16);
    shade(g, ['................', '..BBBBBBBBBBBB..', '.BBBBBBBBBBBBBB.', '.BBBBBBBBBBBBBB.', '.BBwwBwwBwwBwwB.', '.BBwrrwrrwrrwrB.',
      '.BBrrrrrrrrrrrB.', '.BBrrrrrrrrrrrB.', '.BBrrrrrrrrrrrB.', '.BBrrwrrwrrwrrB.', '.BBrwwrwwrwwrwB.', '.BBBBBBBBBBBBBB.',
      '.BBBBBBBBBBBBBB.', '..BBBBBBBBBBBB..', '................', '................'],
      { B: M.bone, r: '#1a0508', w: '#f6efd9' }, 0, 0);
    return g;
  })();
  I['temper-patient'] = (() => {
    const g = grid(16, 16);
    shade(g, ['................', '................', '.aa.......dd....', '.aabbcc...ddaa..', '.aabbccdd.ddaa..', '.aabbccddbbddaa.',
      '.aabbccddbbddaa.', 'OOOOOOOOOOOOOOOO', '................', '...cc......bb...', '.ddccaa..ccbb...', '.ddccaabbccbbdd.',
      '.ddccaabbccbbdd.', '.ddccaabbccbbdd.', 'OOOOOOOOOOOOOOOO', '................'],
      { a: M.blood, b: M.moss, c: M.brass, d: M.iron, O: M.oak }, 0, 0);
    return g;
  })();
  I['temper-cunning'] = (() => {
    const g = grid(16, 16);
    shade(g, ['................', '................', '................', '................', '.....H..........', '.....HH.........',
      '.....HHH........', '.SSSSHHHHHHHHHH.', 'SSSSSHppppppHHHH', 'SSSSSHHHHHHppppH', 'SSSSSHHHHHHHHHHH', '.SSSSHHHHHHppppH',
      '......HHHHHHHHH.', '................', '................', '................'],
      { H: M.bone, p: '#8c7b58', S: M.violet }, 0, 0);
    return g;
  })();
  I['temper-searching'] = (() => {
    const g = grid(16, 16);
    shade(g, ['................', '.....BBBBBB.....', '....BBBBBBBB....', '...BBBBBBBBBB...', '...BBBByyBBBB...', '...BBByyyyBBB...',
      '...BBByyyyBBB...', '...BBBByyBBBB...', '...BBBByyBBBB...', '...BBBByyBBBB...', '...BBByyyyBBB...', '...BBBBBBBBBB...',
      '...BBBBBBBBBB...', '....BBBBBBBB....', '.....BBBBBB.....', '................'],
      { B: M.brass, y: '#ffd27a' }, 0, 0);
    for (const [x, y] of [[7, 4], [6, 5], [6, 6], [7, 7], [7, 8], [7, 9], [6, 10]]) put(g, x, y, '#f6efd9');   // the lamp's brightest
    return g;
  })();
  I['temper-mirror'] = (() => {
    const g = grid(16, 16);
    shade(g, ['................', '...FFFFFFFFFF...', '...FgggggcllF...', '...FgggggclgF...', '...FggggcgggF...', '...FggggcgggF...',
      '...FgggcggggF...', '...FggggcgggF...', '...FgggcggggF...', '...FggcgggggF...', '...FggcgggggF...', '...FlcggggggF...',
      '...FllcgggggF...', '...FgcggggggF...', '...FFFFFFFFFF...', '................'],
      { F: M.iron, g: '#353042', l: '#857b95', c: '#07060b' }, 0, 0);
    return g;
  })();

  /* ---------- Enamel & Signal (owner, 8 Dec 2026; docs/UI_DIRECTIONS.md section 3 D) ----------
   * The interface is a set of enamel signs: black plates with a cream pinstripe and a screw at each corner, signal
   * yellow for what is yours (and the one thing to do next), violet for theirs, a flat colour for a tag. Cards are dark
   * plates too, their pinstripe in the rarity's colour. Only the interface changes: the board, its housing, the pieces,
   * their rank badges and the effects keep their own art. The plates replace the oak, brass and paper assets of the
   * same names, so every rule that places one of those places these. */
  const EN = {
    iron: '#0b0a0e', black: '#1f1e25', card: '#24232b', lit: '#383641', shade: '#16151b', cream: '#ece3c8',
    yellow: '#e3b236', violet: '#6e3483', red: '#b8323a', green: '#3f7a4a', screw: ['#cfc6ad', '#8e8775', '#4a4652'],
  };
  const cut1 = g => notch(g, 1, [[0, 0], [1, 0], [0, 1], [1, 1]]);
  // A sign plate: an iron edge, the enamel, a pinstripe one pixel in; it stands one pixel proud of the wall (the
  // second iron row at its foot). For buttons, plaques and tabs.
  function enPlate(fill, stripe, opts) {
    opts = opts || {};
    const f = fill;
    return frame({
      t: 4, r: 4, b: 5, l: 4, e: 8, fill: f,
      p: { top: [EN.iron, opts.lit || f, f, stripe], left: [EN.iron, opts.lit || f, f, stripe], right: [EN.iron, f, f, stripe], bottom: [EN.iron, EN.iron, f, f, stripe] },
      post: cut1,
    });
  }
  // A large sign (panels, the HUD): a wider margin, the pinstripe set in, a screw in each corner.
  function enSign(fill, stripe) {
    const f = fill;
    return frame({
      t: 6, r: 6, b: 7, l: 6, e: 16, fill: f,
      p: {
        top: [EN.iron, f, f, f, stripe, f], left: [EN.iron, f, f, f, stripe, f],
        right: [EN.iron, f, f, f, stripe, f], bottom: [EN.iron, EN.iron, f, f, f, stripe, f],
      },
      post: (g, W, H) => {
        cut1(g);
        for (const [x, y] of [[2, 2], [W - 4, 2], [2, H - 5], [W - 4, H - 5]]) {
          put(g, x, y, EN.screw[0]); put(g, x + 1, y, EN.screw[1]); put(g, x, y + 1, EN.screw[1]); put(g, x + 1, y + 1, EN.screw[2]);
        }
      },
    });
  }
  // A card: a dark plate lit along its top and left, the pinstripe in the rarity's colour (no tinted paper).
  function enCard(stripe, edge) {
    const c = EN.card, lit = edge ? edge[0] : EN.lit, dk = edge ? edge[1] : EN.shade;
    return frame({
      t: 5, r: 5, b: 6, l: 5, e: 16, fill: c,
      p: {
        top: [EN.iron, lit, c, stripe, c], left: [EN.iron, lit, c, stripe, c],
        right: [EN.iron, dk, c, stripe, c], bottom: [EN.iron, EN.iron, dk, c, stripe, c],
      },
      post: cut1,
    });
  }
  // A flat enamel field with a one-pixel edge (tags, chips, keys).
  const enFlat = (f, edge, foot) => frame({
    t: 1, r: 1, b: foot ? 2 : 1, l: 1, e: 4, fill: f,
    p: { top: [edge || f], left: [edge || f], right: [edge || f], bottom: foot ? [edge || f, foot] : [edge || f] },
  });
  // A recess (counters, the report line, the relics' niches): shadow on its top and left, a lit lip below.
  const enWell = (f, deep) => frame({
    t: 2, r: 2, b: 2, l: 2, e: 8, fill: f,
    p: { top: [EN.iron, deep || '#0f0e13'], left: [EN.iron, deep || '#0f0e13'], bottom: ['#34323d', EN.shade], right: ['#34323d', EN.shade] },
  });

  // Panels and bars: the black sign, cream pinstripe, screws. Theirs is the same sign; its words carry the violet.
  A.panel = enSign(EN.black, EN.cream);
  A['panel-foe'] = enSign(EN.black, '#a465b8');
  A.rail = enSign(EN.black, EN.cream);
  A.plank = enPlate(EN.black, '#4a4652');
  A.inset = enWell('#17161b');
  A.slot = enWell('#17161b');
  // Paper becomes the card plate: everything you read is cream on dark enamel.
  A.paper = enCard('#8e8775');
  A['paper-old'] = enCard('#5a5664');
  A.slip = enCard('#8e8775');
  A['ash-paper'] = enCard('#a465b8', ['#4e3a58', '#140c18']);
  // Offer cards: the kind rides on the card's head (ui.js), the rarity in the pinstripe: dull cream, signal blue,
  // brass; a legendary is edged in gilt with a vermilion pinstripe, and its lit frame is brighter still.
  const RAR = { common: '#8e8775', uncommon: '#6fa8b8', rare: '#c89c48' };
  for (const k of ['piece', 'relic', 'plain']) {
    for (const [r, s] of Object.entries(RAR)) if (!(k === 'plain' && r === 'common')) A[`card-${k}-${r}`] = enCard(s);
    A[`card-${k}-legendary`] = enCard('#e0603c', ['#e8c66a', '#9a6a24']);
    A[`card-${k}-legendary-lit`] = enCard('#ff8a5c', ['#fff0b0', '#c89c48']);
  }
  /* Tactics (docs/ART_DIRECTION.md, Tactics; the owner, 10 Dec 2026: "We need to ensure tactics and relics are visually
   * distinct from one another"). A relic is a dark enamel plate; a tactic is an order card: cream enamel printed in
   * black, its top right corner clipped on the diagonal (the pinstripe follows the cut), the rarity in the pinstripe's
   * ink. Its socket in the HUD row is the same cream with the same cut, small. */
  const OR = { fill: '#e4dabd', lit: '#f6efd9', dk: '#b4a684', ink: EN.iron };
  // Clip a frame's top right corner: k pixels along each edge, the diagonal edged and striped by prof (outside in).
  function clipTR(g, W, k, prof) {
    for (let y = 0; y < k + prof.length; y++) for (let rx = 0; rx < k + prof.length; rx++) {
      const x = W - 1 - rx, d = rx + y - (k - 1);
      if (d < 0) { put(g, x, y, null); continue; }
      if (d < Math.min(y, rx) && d < prof.length) put(g, x, y, prof[d]);
    }
  }
  function enOrder(stripe) {
    const c = OR.fill;
    return frame({
      t: 7, r: 7, b: 8, l: 7, e: 16, fill: c,
      p: {
        top: [OR.ink, OR.lit, c, stripe, c, c, c], left: [OR.ink, OR.lit, c, stripe, c, c, c],
        right: [OR.ink, OR.dk, c, stripe, c, c, c], bottom: [OR.ink, OR.ink, OR.dk, c, stripe, c, c, c],
      },
      post: (g, W) => { notch(g, 1, [[0, 0], [0, 1], [1, 1]]); clipTR(g, W, 6, [OR.ink, c, c, stripe]); },
    });
  }
  const TAC_RAR = { common: '#6d6656', uncommon: '#2f6f84', rare: '#9a6a1c', legendary: '#b8442a' };
  for (const [r, st] of Object.entries(TAC_RAR)) A[`card-tactic-${r}`] = enOrder(st);
  A['card-tactic-legendary-lit'] = enOrder('#e0603c');
  // The socket: a small cream plate, its corner cut the same way.
  A['tac-socket'] = frame({
    t: 3, r: 3, b: 4, l: 3, e: 8, fill: OR.fill,
    p: { top: [OR.ink, OR.lit, OR.fill], left: [OR.ink, OR.lit, OR.fill], right: [OR.ink, OR.dk, OR.fill], bottom: [OR.ink, OR.ink, OR.dk, OR.fill] },
    post: (g, W) => { notch(g, 1, [[0, 0], [0, 1], [1, 1]]); clipTR(g, W, 3, [OR.ink, OR.fill]); },
  });
  // Buttons: signal yellow (the thing to do next), the black sign (secondary), violet (a power), red (danger).
  // Hover lifts the enamel a step; pressed darkens it (the CSS also sinks the button).
  const BTN = {
    brass: [EN.yellow, '#f0c650', '#c8961e', EN.black, '#f6d670'],
    iron: [EN.black, '#2c2b33', '#17161b', EN.cream, '#34323d'],
    violet: [EN.violet, '#82409a', '#5a2a6c', EN.cream, '#8a4aa2'],
    blood: [EN.red, '#cc3c44', '#962830', EN.cream, '#d4545a'],
  };
  for (const [k, [f, hov, down, stripe, lit]] of Object.entries(BTN)) {
    A['btn-' + k] = enPlate(f, stripe, { lit });
    A['btn-' + k + '-hover'] = enPlate(hov, stripe, { lit });
    A['btn-' + k + '-down'] = enPlate(down, stripe);
  }
  A['btn-on'] = enPlate('#82409a', EN.yellow, { lit: '#a465b8' });
  A['btn-off'] = enPlate('#1b1a20', '#2c2b33');
  A.key = enFlat(EN.cream, null, '#a39a84');
  A.tab = enPlate('#2c2b33', '#5a5664');
  A['tab-on'] = enPlate(EN.yellow, EN.black, { lit: '#f6d670' });
  // Tags: flat enamel in the rule's colour, cream words.
  for (const [k, f] of [['good', '#2f5e3f'], ['warn', '#7a5c14'], ['bad', '#7a1f25'], ['eld', '#4e2560'], ['bone', '#3a3844'], ['iron', '#2c2b33'], ['brass', '#7a5c14']]) A['tag-' + k] = enFlat(f);
  A['plq-you'] = enPlate(EN.yellow, EN.black);
  A['plq-foe'] = enPlate(EN.violet, EN.cream);
  A['plq-dim'] = enPlate('#2c2b33', '#5a5664');
  // Whose turn: a yellow sign for yours, violet for theirs; an action still to take is a recess ringed in the side's colour.
  A['turn-you'] = enPlate(EN.yellow, EN.black, { lit: '#f6d670' });
  A['turn-foe'] = enPlate(EN.violet, EN.cream, { lit: '#8a4aa2' });
  const enSlot = s => frame({
    t: 2, r: 2, b: 2, l: 2, e: 8, fill: '#17161b',
    p: { top: [s, EN.iron], left: [s, EN.iron], bottom: [s, EN.shade], right: [s, EN.shade] },
  });
  A['turn-slot-you'] = enSlot(EN.yellow);
  A['turn-slot-foe'] = enSlot('#a465b8');
  // The army columns' chips: a dark enamel square; a hidden one darker, a fallen one darkest.
  A['chip-you'] = enFlat('#2a2930', '#3a3844');
  A['chip-foe'] = enFlat('#2a2930', '#3a3844');
  A['chip-hidden'] = enFlat('#1c1b21', '#2a2930');
  A['chip-dead'] = enFlat('#16151b', '#1c1b21');
  // A rank's shelf in the army columns: a ruled line under the row.
  A.shelf = frame({ t: 0, r: 0, b: 1, l: 0, e: 16, fill: null, nofill: true, p: { top: [], left: [], right: [], bottom: ['#2c2b33'] } });
  // Sanity's tube: an iron slot; the glass's colour comes from the stylesheet.
  A.tube = frame({ t: 1, r: 1, b: 1, l: 1, e: 8, fill: '#2c2b33', p: { top: [EN.iron], left: [EN.iron], right: [EN.iron], bottom: [EN.iron] } });
  // The grounds: flat enamel black behind everything, flat card inside the panels.
  const flatTex = c => { const g = grid(4, 4); for (let i = 0; i < 16; i++) g.px[i] = c; return g; };
  I['tex-stacks'] = flatTex('#101015');
  I['tex-deep'] = flatTex('#101015');
  I['tex-velvet'] = flatTex(EN.black);
  I['tex-paper'] = flatTex(EN.card);
  // The separator: a yellow rule; its middle a small diamond.
  I.rule = (() => { const g = grid(8, 2); for (let x = 0; x < 8; x++) { put(g, x, 0, '#3a3844'); put(g, x, 1, '#3a3844'); } return g; })();
  I.ornament = (() => { const g = grid(7, 7); for (let y = 0; y < 7; y++) for (let x = 0; x < 7; x++) if (Math.abs(x - 3) + Math.abs(y - 3) <= 3) put(g, x, y, Math.abs(x - 3) + Math.abs(y - 3) === 3 ? EN.iron : EN.yellow); return g; })();
  // The Reckoning's leader (the end card): a dot every third pixel from a line's name to its figure.
  I['rk-dots'] = (() => { const g = grid(3, 1); put(g, 0, 0, '#5a5664'); return g; })();
  // An offer's art window: a sunken well, lit from the top left, and the floor the figure stands on: a dithered pool
  // of light under it and the line where the wall meets the floor.
  A['art-win'] = frame({ t: 2, r: 2, b: 2, l: 2, e: 4, fill: null, nofill: true, p: { top: [EN.iron, '#0f0e13'], left: [EN.iron, '#0f0e13'], right: ['#3a3844', EN.shade], bottom: ['#3a3844', EN.shade] } });
  I['art-bg'] = (() => {
    const W = 144, H = 64, g = grid(W, H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) put(g, x, y, y > 46 ? '#131217' : '#17161c');
    for (let y = 40; y < H; y++) for (let x = 0; x < W; x++) {
      const d = Math.hypot((x + 0.5 - 72) / 52, (y + 0.5 - 52) / 11);
      if (d < 0.62) put(g, x, y, '#25242c');
      else if (d < 0.86) put(g, x, y, (x + y) % 2 ? '#25242c' : '#1d1c23');
      else if (d < 1 && !((x + y) % 2)) put(g, x, y, '#1d1c23');
    }
    for (let x = 1; x < W; x += 2) put(g, x, 46, '#1d1c23');
    return g;
  })();

  /* ---------- Icons (into the sprite registry) ---------- */
  const D = FD.SpriteData = FD.SpriteData || {};
  Object.assign(D, {
    // A master's twist: a red seal, broken.
    i_twist: { w: 16, h: 16, outline: '#1a0508', pal: { d: '#5a1218', m: '#8f1f27', l: '#c23a40', h: '#ef7b72', k: '#1a0508' },
      rows: [
        '................', '.....llhh.......', '...lllmmhhl.....', '..llmmmmmmll....', '..lmmmkkmmmld...', '.lmmmkmmkmmmd...',
        '.lmmkmmmmkmmd...', '.lmmmkmmkmmmd...', '.lmmmmkkmmmmd...', '..dmmmmmmmmd.d..', '..ddmmmmmmdd.dd.', '...ddddddd...d..',
        '.....dd.........', '................', '................', '................'] },
    // Parts (the Works).
    i_gear: { w: 16, h: 16, outline: '#140c06', pal: { d: '#5c3f16', m: '#946b2a', l: '#c89c48', h: '#f0d98c', k: '#140c06' },
      rows: [
        '................', '......hl........', '...h.hllm.m.....', '..hhlllmmmmm....', '...llmmmmmmd....', '.hhlmmkkkmmdd...',
        '.hllmkk.kkmdd...', '..lmmk...kmd....', '.llmmk...kmdd...', '.hlmmkk.kkmdd...', '..lmmmkkkmdd....', '...mmmmmmddd....',
        '..mmmddddddd....', '...d.dddd.d.....', '......dd........', '................'] },
    // Rites (the Order): a candle.
    i_rite: { w: 16, h: 16, outline: '#07060b', pal: { f: '#ffd27a', F: '#f2a93b', w: '#e8dfc6', W: '#c9b994', d: '#a08f6a', b: '#5c3f16' },
      rows: [
        '................', '.......f........', '......fFf.......', '......fFf.......', '.......F........', '.......b........',
        '.....wwWWd......', '.....wwWWd......', '.....wwWWd......', '.....wwWWd......', '.....wwWWd......', '.....wwWWd......',
        '....bbbbbbb.....', '...bbbbbbbbb....', '................', '................'] },
    // The expedition wheel's arrows: a brass wedge (the right one is the left one turned round).
    i_left: { w: 16, h: 16, outline: '#140c06', pal: { d: '#5c3f16', m: '#946b2a', l: '#c89c48', h: '#f0d98c' },
      rows: [
        '................', '.........hl.....', '........hlm.....', '.......hlmm.....', '......hlmmm.....', '.....hlmmmm.....',
        '....hlmmmmm.....', '...hlmmmmmd.....', '...lmmmmmdd.....', '....mmmmmdd.....', '.....mmmmdd.....', '......mmmdd.....',
        '.......mmdd.....', '........mdd.....', '.........dd.....', '................'] },
    // The turn: an hourglass.
    i_turn: { w: 16, h: 16, outline: '#140c06', pal: { b: '#946b2a', B: '#c89c48', g: '#2a2338', s: '#e6dcbc', S: '#c9b994' },
      rows: [
        '................', '...BBBBBBBBB....', '....bbbbbbb.....', '....gsssssg.....', '.....gsssg......', '......gSg.......',
        '.......g........', '......gsg.......', '.....g.s.g......', '....g.sSs.g.....', '....gsSSSsg.....', '....bbbbbbb.....',
        '...BBBBBBBBB....', '................', '................', '................'] },
  });

  D.i_right = Object.assign({}, D.i_left, { rows: D.i_left.rows.map(r => [...r].reverse().join('')) });

  /* ---------- Output ---------- */
  function toCanvas(g) {
    const c = document.createElement('canvas');
    c.width = g.w; c.height = g.h;
    const ctx = c.getContext('2d');
    for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) {
      const v = g.px[y * g.w + x];
      if (!v) continue;
      ctx.fillStyle = v; ctx.fillRect(x, y, 1, 1);
    }
    return c;
  }
  const toURL = g => toCanvas(g).toDataURL('image/png');
  const urls = {};
  // An image asset drawn once on a canvas of its own pixels (the particle layer draws its frames from these).
  const canvases = {};
  const canvasOf = name => (hasDOM && I[name] ? canvases[name] || (canvases[name] = toCanvas(I[name])) : null);
  function install() {
    if (!hasDOM) return;
    const st = document.documentElement.style;
    for (const [k, a] of Object.entries(A)) {
      const u = toURL(a.g), [t, r, b, l] = a.slice;
      urls[k] = u;
      st.setProperty('--sk-' + k, `url(${u}) ${t} ${r} ${b} ${l}${a.fill ? ' fill' : ''} / ${t * U}px ${r * U}px ${b * U}px ${l * U}px repeat`);
      st.setProperty('--sk-' + k + '-bw', `${t * U}px ${r * U}px ${b * U}px ${l * U}px`);
      if (a.fill) st.setProperty('--sk-' + k + '-open', `url(${u}) ${t} ${r} ${b} ${l} / ${t * U}px ${r * U}px ${b * U}px ${l * U}px repeat`);
    }
    // Icons the stylesheet draws itself (list markers, labels): --ic-<name>, at 2x.
    if (FD.Sprites) for (const n of ['i_twist', 'i_gear', 'i_rite', 'i_turn', 'i_silver', 'i_sanity', 'i_seen', 'i_mask', 'i_star', 'i_eye', 'i_skull', 'i_wake', 'i_asleep', 'i_steel']) {
      const u = FD.Sprites.url(n);
      if (u) st.setProperty('--ic-' + n.slice(2), `url(${u})`);
    }
    for (const [k, g] of Object.entries(I)) {
      const u = toURL(g);
      urls[k] = u;
      st.setProperty('--sk-' + k, `url(${u})`);
      st.setProperty('--sk-' + k + '-size', `${g.w * U}px ${g.h * U}px`);
    }
  }
  install();
  FD.Skin = { U, M, A, I, urls, grid, shade, frame, toURL, toCanvas, canvasOf, hash };
})(typeof self !== 'undefined' ? self : this);
