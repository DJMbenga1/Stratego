/* The floor maps (Enamel & Signal, owner 8 Dec 2026; docs/UI_DIRECTIONS.md): every floor's map is the Salt
 * Catacombs' carved on that floor in its own matter. The matter is the rock; the ways between the rooms are cut
 * through it with a crust at their edge; the rooms are chambers; the way you came is marked in the floor's own trail.
 * Drawn in pixels at the interface's scale (2 CSS px a pixel) into the map's canvas (js/ui.js drawPaths). The rooms'
 * plates and their labels are the page's own buttons over it. */
(function (root) {
  'use strict';
  const FD = root.FD = root.FD || {};
  function hash(a, b, c) {
    let h = Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263) + Math.imul((c | 0) + 7, 1442695041);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }
  const RGB = new Map();
  const rgb = c => {
    let v = RGB.get(c);
    if (!v) { v = [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)]; RGB.set(c, v); }
    return v;
  };
  // A pixel grid over an RGBA buffer.
  function surface(W, H) {
    const px = new Uint8ClampedArray(W * H * 4);
    const put = (x, y, c) => {
      if (!c || x < 0 || y < 0 || x >= W || y >= H) return;
      const [r, g, b] = rgb(c), i = (y * W + x) * 4;
      px[i] = r; px[i + 1] = g; px[i + 2] = b; px[i + 3] = 255;
    };
    const rect = (x0, y0, w, h, c) => { for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) put(x, y, c); };
    return { W, H, px, put, rect };
  }
  function line(x1, y1, x2, y2) {
    const pts = []; let x = Math.round(x1), y = Math.round(y1); const X = Math.round(x2), Y = Math.round(y2);
    const dx = Math.abs(X - x), dy = -Math.abs(Y - y), sx = x < X ? 1 : -1, sy = y < Y ? 1 : -1; let e = dx + dy;
    for (;;) { pts.push([x, y]); if (x === X && y === Y) break; const e2 = 2 * e; if (e2 >= dy) { e += dy; x += sx; } if (e2 <= dx) { e += dx; y += sy; } }
    return pts;
  }
  const solid = c => (typeof c === 'function' ? c : () => c);

  /* The six matters, Floor I to VI. */
  const MATTER = [
    // I. shelves of spines for rock, loose paper at the edges, the way you went in red ink
    {
      rock(x, y) {
        const row = Math.floor(y / 22), band = y % 22, sx = x + row * 5, h = hash(Math.floor(sx / 3), row, 5);
        if (band >= 20) return band === 20 ? '#2c2016' : '#0c0806';
        if (band < 2 + Math.floor(h * 5)) return '#0c0806';
        if (sx % 3 === 2) return '#110b08';
        return ['#241810', '#1d1618', '#241d12', '#1a181c', '#22140e', '#1b1c16'][Math.floor(h * 6)];
      },
      niche(s, x, y, i) { s.rect(x, y, 9, 10, '#080504'); s.rect(x, y + 10, 9, 1, '#2c2016'); if (hash(i, 3, 5) < .4) { s.rect(x + 2, y + 7, 4, 2, '#8a7a58'); s.put(x + 2, y + 7, '#a8956a'); } },
      crust: (x, y) => (hash(x, y, 7) < .5 ? '#cdbb8e' : '#a8956a'),
      floor: { taken: '#5a4430', next: '#4a3828', other: '#3a2c20' }, sparkle: '#f2e2b0', glint: '#f2e2b0',
      mark(s, x, y, i) { if (i % 4 < 2) s.put(x, y, '#c0473f'); },
    },
    // II. oxblood leather for rock, gilt at every edge, the way you went picked out in gold
    {
      rock(x, y) { const h = hash(x >> 1, y >> 1, 21), h2 = hash(x, y, 4); return h < .18 ? '#2a0c08' : h > .86 ? '#3c140e' : h2 < .05 ? '#220905' : '#310f0a'; },
      niche(s, x, y) { const cx = x + 6, cy = y + 2; for (let j = -2; j <= 2; j++) for (let k = -2; k <= 2; k++) if (Math.abs(j) + Math.abs(k) <= 2) s.put(cx + j, cy + k, Math.abs(j) + Math.abs(k) === 2 ? '#7a5a26' : '#c89c48'); s.put(cx, cy, '#f0d98c'); },
      crust: (x, y) => ((x + y) % 2 ? '#c89c48' : '#a07a30'),
      floor: { taken: '#6a2a1c', next: '#5a2216', other: '#4a1a12' }, sparkle: '#f0d98c', glint: '#f0d98c',
      mark(s, x, y, i) { if (i % 3 === 0) { s.put(x, y, '#f0d98c'); s.put(x + 1, y + 1, '#8a6326'); } },
      after(s) {
        const { W, H } = s;
        for (let i = 0; i < W; i++) for (const y of [5, H - 6]) s.put(i, y, i % 2 ? '#d8b35e' : '#a07a30');
        for (let j = 0; j < H; j++) for (const x of [5, W - 6]) s.put(x, j, j % 2 ? '#d8b35e' : '#a07a30');
        for (const [cx, cy, fx, fy] of [[0, 0, 1, 1], [W - 1, 0, -1, 1], [0, H - 1, 1, -1], [W - 1, H - 1, -1, -1]])
          for (let y = 0; y < 18; y++) for (let x = 0; x < 18 - y; x++) s.put(cx + x * fx, cy + y * fy, x + y > 15 ? '#5c3f16' : (x < 2 || y < 2) ? '#f0d98c' : '#c89c48');
      },
    },
    // III. black stone for rock, every way flooded, moss at the edges, stepping stones where you went
    {
      rock(x, y) {
        const r = Math.floor(y / 10), o = (r % 2) * 9;
        if (y % 10 === 0 || (x + o) % 18 === 0) return '#070d0f';
        const h = hash(Math.floor((x + o) / 18), r, 31);
        return hash(x, y, 8) < .03 ? '#1f3b2c' : h < .3 ? '#101a1c' : h > .75 ? '#182426' : '#141f21';
      },
      niche(s, x, y) { s.rect(x, y, 12, 5, '#1c2624'); s.rect(x, y, 12, 1, '#3a4a44'); s.rect(x, y + 5, 12, 1, '#070d0f'); s.put(x + 5, y + 2, '#3a4a44'); s.put(x + 6, y + 2, '#3a4a44'); },
      crust: (x, y) => (hash(x, y, 6) < .25 ? '#2f5e3f' : '#55665f'),
      floor: { taken: '#133a44', next: '#0f2e36', other: '#0c2228' }, sparkle: '#7fd0c8', glint: '#7fd0c8',
      inWay(s, x, y) { if ((y + Math.floor(Math.sin(x / 5) * 2)) % 6 === 0 && hash(x >> 1, y, 3) < .6) s.put(x, y, '#1d5560'); },
      mark(s, x, y, i) { if (i % 9 === 4) { s.rect(x - 2, y - 1, 4, 3, '#8fa89a'); s.rect(x - 2, y - 1, 4, 1, '#c4d6ca'); s.rect(x - 2, y + 2, 4, 1, '#2f4a42'); } },
    },
    // IV. the rock itself, salt-crusted, burial niches in the walls
    {
      rock(x, y) { const h = hash(x >> 2, y >> 2, 31), h2 = hash(x, y, 2); return h < .3 ? '#18171c' : h > .8 ? '#24222a' : h2 < .04 ? '#2e2c34' : '#1e1d23'; },
      niche(s, x, y, i) { s.rect(x, y, 12, 5, '#0c0b0f'); s.rect(x, y + 5, 12, 1, '#3a3842'); if (hash(i, 3, 5) < .5) { s.put(x + 3, y + 2, '#bfbab0'); s.put(x + 4, y + 2, '#bfbab0'); s.put(x + 3, y + 3, '#7a766e'); } },
      crust: '#d8d6cc', floor: { taken: '#5c5864', next: '#4a4652', other: '#3a3740' }, sparkle: '#f2f0e6', glint: '#f2f0e6',
      mark(s, x, y, i) { if (i % 6 === 0) s.put(x - 1, y, '#8a8692'); else if (i % 6 === 3) s.put(x + 1, y, '#8a8692'); },
    },
    // V. riveted plate for rock, the ducts lined with copper, vents in the iron, sparks where you went
    {
      rock(x, y) {
        const seam = x % 70 === 0 || y % 62 === 0, riv = ((x % 70 === 5 || x % 70 === 65) && y % 12 === 6) || ((y % 62 === 5 || y % 62 === 57) && x % 12 === 6);
        return seam ? '#121318' : riv ? '#4a4e58' : hash(x, y, 5) < .05 ? '#262830' : '#1e2026';
      },
      niche(s, x, y) { s.rect(x, y, 12, 6, '#0c0d10'); for (let k = 1; k < 12; k += 2) s.rect(x + k, y + 1, 1, 4, '#2e3038'); s.rect(x, y + 6, 12, 1, '#3a3d45'); },
      crust: (x, y) => (hash(x, y, 3) < .2 ? '#e8a060' : hash(x, y, 4) < .15 ? '#6a3418' : '#b8692e'),
      floor: { taken: '#3a3d45', next: '#2e3038', other: '#24262c' }, sparkle: '#e8a060', glint: '#e8a060',
      mark(s, x, y, i) { if (i % 6 === 0) s.put(x - 1, y, '#e8a060'); else if (i % 6 === 3) s.put(x + 1, y, '#e8a060'); },
    },
    // VI. living flesh for rock, the ways hollow veins lined with membrane, closed eyes in the walls
    {
      rock(x, y) { const h = hash(x >> 3, y >> 3, 41), h2 = hash(x >> 1, y >> 1, 3); return h < .3 ? '#260c20' : h > .75 ? '#3a1430' : h2 < .1 ? '#2e1028' : '#301229'; },
      before(s) {
        const n = Math.round(40 * s.W * s.H / (420 * 372));
        for (let i = 0; i < n; i++) {
          let x = hash(i, 1, 7) * s.W, y = hash(i, 2, 7) * s.H, a = hash(i, 3, 7) * 6.3;
          for (let k = 0; k < 30; k++) { s.put(Math.round(x), Math.round(y), '#4a1a3e'); a += (hash(i, k, 9) - .5) * .8; x += Math.cos(a); y += Math.sin(a); }
        }
      },
      niche(s, x, y, i) {
        const open = hash(i, 3, 5) < .18, eye = ['..xxxxxxx..', '.xiiiiiiix.', '..xxxxxxx..'];
        for (let r = 0; r < 3; r++) for (let c = 0; c < 11; c++) { const ch = eye[r][c]; if (ch !== '.') s.put(x + c, y + r, ch === 'x' ? '#12040e' : open ? (c === 5 ? '#b8323a' : '#e8d8c8') : '#5a2450'); }
      },
      crust: (x, y) => (hash(x, y, 5) < .3 ? '#b04a7a' : '#7a3a6a'),
      floor: { taken: '#5a2050', next: '#4c1a42', other: '#3e1436' }, sparkle: '#f080b0', glint: '#f080b0',
      mark(s, x, y, i) { if (i % 6 === 0) s.put(x - 1, y, '#e05a7a'); else if (i % 6 === 3) s.put(x + 1, y, '#e05a7a'); },
    },
  ];
  const matter = act => MATTER[(Math.max(1, act | 0) - 1) % MATTER.length];

  // The ways in pixels: [x1, y1, x2, y2, cls] in percent of the map (js/ui.js renderMap), cls '' a way not taken,
  // 'done' the way you came, 'open' a way you may take now.
  function ways(list, W, H) {
    return list.map(([x1, y1, x2, y2, cls]) => ({
      a: [Math.round(x1 / 100 * (W - 1)), Math.round(y1 / 100 * (H - 1))],
      b: [Math.round(x2 / 100 * (W - 1)), Math.round(y2 / 100 * (H - 1))], cls,
    })).map(w => Object.assign(w, { pts: line(w.a[0], w.a[1], w.b[0], w.b[1]) }));
  }
  const FLOOR = { done: 'taken', open: 'next', '': 'other' };

  let cache = { key: '', canvas: null };
  // The floor's map without its glints: the rock, the niches, the ways and the rooms carved, the way you came marked.
  function base(W, H, act, list) {
    const key = `${W}x${H}:${act}:${JSON.stringify(list)}`;
    if (cache.key === key && cache.canvas) return cache.canvas;
    const P = matter(act), s = surface(W, H), crust = solid(P.crust);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) s.put(x, y, P.rock(x, y));
    if (P.before) P.before(s);
    const niches = Math.round(26 * W * H / (420 * 372));
    for (let i = 0; i < niches; i++) P.niche(s, Math.floor(hash(i, 1, 5) * (W - 30)) + 10, Math.floor(hash(i, 2, 5) * (H - 40)) + 10, i);
    const E = ways(list, W, H);
    const carve = (pts, w, col) => pts.forEach(([x, y]) => {
      const r = w + (hash(x >> 1, y >> 1, 3) < .3 ? 1 : 0);
      for (let j = -r; j <= r; j++) for (let k = -r; k <= r; k++) if (j * j + k * k <= r * r) s.put(x + j, y + k, col(x + j, y + k));
    });
    // The order matters: the way you came over the ways not taken, the open ways over both.
    const order = ['', 'done', 'open'], sorted = E.slice().sort((p, q) => order.indexOf(p.cls) - order.indexOf(q.cls));
    for (const e of sorted) carve(e.pts, 5, crust);
    for (const e of sorted) carve(e.pts, 4, solid(P.floor[FLOOR[e.cls] || 'other']));
    // The rooms: a chamber where the ways meet, the master's larger (the room at the foot of the map).
    const rooms = new Map();
    for (const e of E) for (const p of [e.a, e.b]) if (p[1] > 2) rooms.set(p.join(','), p);
    const foot = Math.max(...[...rooms.values()].map(p => p[1]));
    // A room's plate stands above its label, so the chamber is centred a little above the room's point.
    for (const [x, y0] of rooms.values()) {
      const R = y0 === foot ? 26 : 16, y = y0 - (y0 === foot ? 5 : 4);
      for (let j = -R - 2; j <= R + 2; j++) for (let k = -R - 2; k <= R + 2; k++) {
        const d = j * j + k * k;
        if (d <= R * R) s.put(x + j, y + k, solid(P.floor.other)(x + j, y + k));
        else if (d <= (R + 2) * (R + 2) && hash(x + j, y + k, 4) < .7) s.put(x + j, y + k, crust(x + j, y + k));
      }
    }
    if (P.inWay) for (const e of E) for (const [x, y] of e.pts) for (let j = -4; j <= 4; j++) for (let k = -4; k <= 4; k++) if (j * j + k * k <= 16) P.inWay(s, x + j, y + k, e);
    for (const e of E) for (const [x, y] of e.pts) if (hash(x, y, 9) < .08) s.put(x + (hash(x, y, 1) < .5 ? 3 : -3), y, P.sparkle);
    for (const e of E) if (e.cls === 'done') e.pts.forEach(([x, y], i) => P.mark(s, x, y, i));
    if (P.after) P.after(s);
    const cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    cv.getContext('2d').putImageData(new ImageData(s.px, W, H), 0, 0);
    cache = { key, canvas: cv };
    return cv;
  }
  // Onto a 2D context: one pixel of the floor's colour.
  const dot = (ctx, x, y, c) => { ctx.fillStyle = c; ctx.fillRect(x, y, 1, 1); };
  function draw(ctx, W, H, act, list, phase) {
    ctx.clearRect(0, 0, W, H);
    ctx.drawImage(base(W, H, act, list), 0, 0);
    // The ways you may take now: a light walks down each.
    const P = matter(act);
    for (const e of ways(list, W, H)) if (e.cls === 'open') e.pts.forEach(([x, y], i) => { if ((i + phase) % 6 === 0) { dot(ctx, x, y, P.glint); dot(ctx, x + 1, y, P.glint); } });
  }
  // The walk to the chosen room (js/ui.js travelTo): the way is floored as a way taken and marked, a step at a time.
  function step(ctx, act, x, y, i) {
    const P = matter(act), fl = solid(P.floor.taken);
    for (let j = -3; j <= 3; j++) for (let k = -3; k <= 3; k++) if (j * j + k * k <= 9) dot(ctx, x + j, y + k, fl(x + j, y + k));
    const s = { put: (px, py, c) => c && dot(ctx, px, py, c), rect: (x0, y0, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(x0, y0, w, h); } };
    P.mark(s, x, y, i);
  }
  FD.FloorMaps = { draw, step, base, count: MATTER.length };
})(typeof self !== 'undefined' ? self : this);
