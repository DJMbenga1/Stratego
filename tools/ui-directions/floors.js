/* UI directions prototype: the six floors, each its own place. A floor brings its own map (its passages
 * carved through the floor's own matter), its battlefield (ground, blocks, the housing round the board), a backdrop, a light and its
 * dust. The interface's direction (directions.js) frames all six the same way. */
(function (root) {
  'use strict';
  const { grid, put, get, url, rect, hash, frame, bi, bw, tex, texCss, img, ellipse, outline } = root.PX;
  const MW = 420, MH = 372;   // the map, in logical pixels (2 CSS px each)

  /* ---------- path helpers ---------- */
  function line(x1, y1, x2, y2) {
    const pts = []; let x = Math.round(x1), y = Math.round(y1); const X = Math.round(x2), Y = Math.round(y2);
    const dx = Math.abs(X - x), dy = -Math.abs(Y - y), sx = x < X ? 1 : -1, sy = y < Y ? 1 : -1; let e = dx + dy;
    for (;;) { pts.push([x, y]); if (x === X && y === Y) break; const e2 = 2 * e; if (e2 >= dy) { e += dy; x += sx; } if (e2 <= dx) { e += dx; y += sy; } }
    return pts;
  }
  const poly = ps => ps.slice(1).reduce((acc, p, i) => acc.concat(line(ps[i][0], ps[i][1], p[0], p[1]).slice(i ? 1 : 0)), []);
  const ortho = (a, b) => { const my = Math.round((a[1] + b[1]) / 2); return poly([a, [a[0], my], [b[0], my], b]); };
  const diag = (a, b) => {   // vertical, then a 45-degree run, then vertical (a route diagram)
    const dx = b[0] - a[0], run = Math.abs(dx), mid = (a[1] + b[1]) / 2;
    const y1 = Math.round(mid - run / 2), y2 = y1 + run;
    if (y1 < a[1] + 6 || y2 > b[1] - 6) return poly([a, b]);
    return poly([a, [a[0], y1], [b[0], y2], b]);
  };
  const wavy = (a, b, amp, seed) => {
    const n = Math.max(2, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 4)), ps = [];
    const nx = -(b[1] - a[1]), ny = b[0] - a[0], L = Math.hypot(nx, ny) || 1;
    for (let i = 0; i <= n; i++) {
      const t = i / n, w = Math.sin(t * Math.PI * 2.2 + seed) * amp * Math.sin(t * Math.PI);
      ps.push([Math.round(a[0] + (b[0] - a[0]) * t + nx / L * w), Math.round(a[1] + (b[1] - a[1]) * t + ny / L * w)]);
    }
    return poly(ps);
  };
  const dot = (g, x, y, r, c) => { for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if (i * i + j * j <= r * r + r) put(g, x + i, y + j, c); };

  // Node positions on the map, from the run's rows (data.js).
  function layout(map) {
    const n = map.rows.length, pos = {};
    map.rows.forEach((row, i) => row.forEach(node => {
      const y = i === n - 1 ? MH - 66 : 64 + i * ((MH - 196) / (n - 2));
      pos[node.id] = [Math.round(28 + node.x * (MW - 56)), Math.round(y), node, i];
    }));
    return pos;
  }
  function edges(map) {
    const out = [], trail = new Set(map.rows.flat().filter(n => n.done).map(n => n.id));
    const here = map.rows.flat().find(n => n.here);
    for (const row of map.rows) for (const n of row) for (const to of n.to) {
      const tn = map.rows.flat().find(q => q.id === to);
      out.push({ a: n.id, b: to, taken: trail.has(n.id) && trail.has(to), next: here && n.id === here.id && tn.open });
    }
    return out;
  }

  /* ---------- the map: every floor's passages as they were dug ----------
   * The Salt Catacombs' map, carved on every floor (owner, 8 Dec 2026): the floor's own matter is the rock,
   * the ways are cut through it with a crust at their edge, the rooms are chambers. Only the matter changes. */
  const solid = c => typeof c === 'function' ? c : () => c;
  function tunnels(P) {
    const crust = solid(P.crust), fl = { taken: solid(P.floor.taken), next: solid(P.floor.next), other: solid(P.floor.other) };
    return {
      drawMap(g, map) {
        for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) put(g, x, y, P.rock(x, y));
        if (P.before) P.before(g);
        for (let i = 0; i < 26; i++) P.niche(g, Math.floor(hash(i, 1, 5) * (MW - 30)) + 10, Math.floor(hash(i, 2, 5) * (MH - 40)) + 10, i);
        const pos = layout(map), E = edges(map), way = e => line(pos[e.a][0], pos[e.a][1], pos[e.b][0], pos[e.b][1]);
        const carve = (pts, w, col) => pts.forEach(([x, y]) => { const r = w + (hash(x >> 1, y >> 1, 3) < .3 ? 1 : 0); for (let j = -r; j <= r; j++) for (let k = -r; k <= r; k++) if (j * j + k * k <= r * r) put(g, x + j, y + k, col(x + j, y + k)); });
        for (const e of E) carve(way(e), 5, crust);
        for (const e of E) carve(way(e), 4, e.taken ? fl.taken : e.next ? fl.next : fl.other);
        if (P.inWay) for (const e of E) for (const [x, y] of way(e)) for (let j = -4; j <= 4; j++) for (let k = -4; k <= 4; k++) if (j * j + k * k <= 16) P.inWay(g, x + j, y + k, e);
        for (const e of E) for (const [x, y] of way(e)) if (hash(x, y, 9) < .08) put(g, x + (hash(x, y, 1) < .5 ? 3 : -3), y, P.sparkle);
        for (const e of E) if (e.taken) way(e).forEach(([x, y], i) => P.mark ? P.mark(g, x, y, i) : (i % 6 === 0 ? put(g, x - 1, y, P.trail) : i % 6 === 3 ? put(g, x + 1, y, P.trail) : 0));
        if (P.after) P.after(g);
      },
      node(state, boss) {
        const R = boss ? 18 : 12, S = R * 2 + 6, N = P.node;
        return img(S, S, g => {
          ellipse(g, S / 2, S / 2, R + 2, R + 2, (x, y) => hash(x, y, 4) < .7 ? N.crust : null);
          ellipse(g, S / 2, S / 2, R, R, (x, y, d) => d > .7 ? N.rim : state === 'lock' ? N.lock : state === 'done' ? N.done : N.open);
          for (let i = 0; i < 8; i++) { const t = i / 8 * Math.PI * 2, x = Math.round(S / 2 + Math.cos(t) * (R - 3)), y = Math.round(S / 2 + Math.sin(t) * (R - 3)); put(g, x, y, N.dots); put(g, x + 1, y, N.dots); }
          if (state === 'open' || state === 'here') ellipse(g, S / 2, S / 2, R + 3, R + 3, (x, y, d) => d > .88 ? N.ring : null);
        });
      },
    };
  }
  const MATTER = {
    // I. shelves of spines for rock, loose paper at the edges, the way you went in red ink
    stacks: {
      rock(x, y) {
        const row = Math.floor(y / 22), band = y % 22, sx = x + row * 5, h = hash(Math.floor(sx / 3), row, 5);
        if (band >= 20) return band === 20 ? '#2c2016' : '#0c0806';
        if (band < 2 + Math.floor(h * 5)) return '#0c0806';
        if (sx % 3 === 2) return '#110b08';
        return ['#241810', '#1d1618', '#241d12', '#1a181c', '#22140e', '#1b1c16'][Math.floor(h * 6)];
      },
      niche(g, x, y, i) { rect(g, x, y, 9, 10, '#080504'); rect(g, x, y + 10, 9, 1, '#2c2016'); if (hash(i, 3, 5) < .4) { rect(g, x + 2, y + 7, 4, 2, '#8a7a58'); put(g, x + 2, y + 7, '#a8956a'); } },
      crust: (x, y) => hash(x, y, 7) < .5 ? '#cdbb8e' : '#a8956a',
      floor: { taken: '#5a4430', next: '#4a3828', other: '#3a2c20' }, sparkle: '#f2e2b0', trail: '#c0473f',
      mark(g, x, y, i) { if (i % 4 < 2) put(g, x, y, '#c0473f'); },
      node: { crust: '#cdbb8e', rim: '#21160e', lock: '#3a2c20', done: '#4a3828', open: '#5a4430', dots: '#140e0a', ring: '#f2e2b0' },
    },
    // II. oxblood leather for rock, gilt at every edge, the way you went picked out in gold
    leather: {
      rock(x, y) { const h = hash(x >> 1, y >> 1, 21), h2 = hash(x, y, 4); return h < .18 ? '#2a0c08' : h > .86 ? '#3c140e' : h2 < .05 ? '#220905' : '#310f0a'; },
      niche(g, x, y) { const cx = x + 6, cy = y + 2; for (let j = -2; j <= 2; j++) for (let k = -2; k <= 2; k++) if (Math.abs(j) + Math.abs(k) <= 2) put(g, cx + j, cy + k, Math.abs(j) + Math.abs(k) === 2 ? '#7a5a26' : '#c89c48'); put(g, cx, cy, '#f0d98c'); },
      crust: (x, y) => (x + y) % 2 ? '#c89c48' : '#a07a30',
      floor: { taken: '#6a2a1c', next: '#5a2216', other: '#4a1a12' }, sparkle: '#f0d98c', trail: '#f0d98c',
      mark(g, x, y, i) { if (i % 3 === 0) { put(g, x, y, '#f0d98c'); put(g, x + 1, y + 1, '#8a6326'); } },
      after(g) {
        for (let i = 0; i < MW; i++) for (const y of [5, MH - 6]) put(g, i, y, i % 2 ? '#d8b35e' : '#a07a30');
        for (let j = 0; j < MH; j++) for (const x of [5, MW - 6]) put(g, x, j, j % 2 ? '#d8b35e' : '#a07a30');
        for (const [cx, cy, fx, fy] of [[0, 0, 1, 1], [MW - 1, 0, -1, 1], [0, MH - 1, 1, -1], [MW - 1, MH - 1, -1, -1]])
          for (let y = 0; y < 18; y++) for (let x = 0; x < 18 - y; x++) put(g, cx + x * fx, cy + y * fy, x + y > 15 ? '#5c3f16' : (x < 2 || y < 2) ? '#f0d98c' : '#c89c48');
      },
      node: { crust: '#c89c48', rim: '#1a0604', lock: '#4a1a12', done: '#5a2216', open: '#6a2a1c', dots: '#2a0c06', ring: '#f0d98c' },
    },
    // III. black stone for rock, every way flooded, moss at the edges, stepping stones where you went
    drowned: {
      rock(x, y) {
        const r = Math.floor(y / 10), o = (r % 2) * 9;
        if (y % 10 === 0 || (x + o) % 18 === 0) return '#070d0f';
        const h = hash(Math.floor((x + o) / 18), r, 31);
        return hash(x, y, 8) < .03 ? '#1f3b2c' : h < .3 ? '#101a1c' : h > .75 ? '#182426' : '#141f21';
      },
      niche(g, x, y) { rect(g, x, y, 12, 5, '#1c2624'); rect(g, x, y, 12, 1, '#3a4a44'); rect(g, x, y + 5, 12, 1, '#070d0f'); put(g, x + 5, y + 2, '#3a4a44'); put(g, x + 6, y + 2, '#3a4a44'); },
      crust: (x, y) => hash(x, y, 6) < .25 ? '#2f5e3f' : '#55665f',
      floor: { taken: '#133a44', next: '#0f2e36', other: '#0c2228' }, sparkle: '#7fd0c8', trail: '#a8c8b8',
      inWay(g, x, y) { if ((y + Math.floor(Math.sin(x / 5) * 2)) % 6 === 0 && hash(x >> 1, y, 3) < .6) put(g, x, y, '#1d5560'); },
      mark(g, x, y, i) { if (i % 9 === 4) { rect(g, x - 2, y - 1, 4, 3, '#8fa89a'); rect(g, x - 2, y - 1, 4, 1, '#c4d6ca'); rect(g, x - 2, y + 2, 4, 1, '#2f4a42'); } },
      node: { crust: '#55665f', rim: '#070d0f', lock: '#0c2228', done: '#0f2e36', open: '#133a44', dots: '#061418', ring: '#7fd0c8' },
    },
    // IV. the rock itself, salt-crusted, burial niches in the walls
    salt: {
      rock(x, y) { const h = hash(x >> 2, y >> 2, 31), h2 = hash(x, y, 2); return h < .3 ? '#18171c' : h > .8 ? '#24222a' : h2 < .04 ? '#2e2c34' : '#1e1d23'; },
      niche(g, x, y, i) { rect(g, x, y, 12, 5, '#0c0b0f'); rect(g, x, y + 5, 12, 1, '#3a3842'); if (hash(i, 3, 5) < .5) { put(g, x + 3, y + 2, '#bfbab0'); put(g, x + 4, y + 2, '#bfbab0'); put(g, x + 3, y + 3, '#7a766e'); } },
      crust: '#d8d6cc', floor: { taken: '#5c5864', next: '#4a4652', other: '#3a3740' }, sparkle: '#f2f0e6', trail: '#8a8692',
      node: { crust: '#d8d6cc', rim: '#2a2830', lock: '#3a3740', done: '#4a4652', open: '#5c5864', dots: '#141317', ring: '#f2f0e6' },
    },
    // V. riveted plate for rock, the ducts lined with copper, vents in the iron, sparks where you went
    iron: {
      rock(x, y) {
        const seam = x % 70 === 0 || y % 62 === 0, riv = ((x % 70 === 5 || x % 70 === 65) && y % 12 === 6) || ((y % 62 === 5 || y % 62 === 57) && x % 12 === 6);
        return seam ? '#121318' : riv ? '#4a4e58' : hash(x, y, 5) < .05 ? '#262830' : '#1e2026';
      },
      niche(g, x, y) { rect(g, x, y, 12, 6, '#0c0d10'); for (let k = 1; k < 12; k += 2) rect(g, x + k, y + 1, 1, 4, '#2e3038'); rect(g, x, y + 6, 12, 1, '#3a3d45'); },
      crust: (x, y) => hash(x, y, 3) < .2 ? '#e8a060' : hash(x, y, 4) < .15 ? '#6a3418' : '#b8692e',
      floor: { taken: '#3a3d45', next: '#2e3038', other: '#24262c' }, sparkle: '#e8a060', trail: '#e8a060',
      node: { crust: '#b8692e', rim: '#0c0d10', lock: '#24262c', done: '#2e3038', open: '#3a3d45', dots: '#0c0d10', ring: '#e8a060' },
    },
    // VI. living flesh for rock, the ways hollow veins lined with membrane, closed eyes in the walls
    flesh: {
      rock(x, y) { const h = hash(x >> 3, y >> 3, 41), h2 = hash(x >> 1, y >> 1, 3); return h < .3 ? '#260c20' : h > .75 ? '#3a1430' : h2 < .1 ? '#2e1028' : '#301229'; },
      before(g) {
        for (let i = 0; i < 40; i++) {
          let x = hash(i, 1, 7) * MW, y = hash(i, 2, 7) * MH, a = hash(i, 3, 7) * 6.3;
          for (let k = 0; k < 30; k++) { put(g, Math.round(x), Math.round(y), '#4a1a3e'); a += (hash(i, k, 9) - .5) * .8; x += Math.cos(a); y += Math.sin(a); }
        }
      },
      niche(g, x, y, i) {
        const open = hash(i, 3, 5) < .18, eye = ['..xxxxxxx..', '.xiiiiiiix.', '..xxxxxxx..'];
        for (let r = 0; r < 3; r++) for (let c = 0; c < 11; c++) { const ch = eye[r][c]; if (ch !== '.') put(g, x + c, y + r, ch === 'x' ? '#12040e' : open ? (c === 5 ? '#b8323a' : '#e8d8c8') : '#5a2450'); }
      },
      crust: (x, y) => hash(x, y, 5) < .3 ? '#b04a7a' : '#7a3a6a',
      floor: { taken: '#5a2050', next: '#4c1a42', other: '#3e1436' }, sparkle: '#f080b0', trail: '#e05a7a',
      node: { crust: '#9a3a6a', rim: '#12040e', lock: '#3e1436', done: '#4c1a42', open: '#5a2050', dots: '#12040e', ring: '#f080b0' },
    },
  };

  const F = {};

  /* ---------- I. The Marrow Collection: a plan of the stacks on cartridge paper ---------- */
  F[1] = {
    name: 'The Marrow Collection', map: 'The stacks as they were cut', light: '#f2c070',
    idea: 'The ways are cut through the stacks themselves: shelves of spines for rock, loose paper at the edges, the way you went in red ink. The board is the reading room’s parquet, boxed in a bookcase.',
    ink: '#f2e2b0', lab: '#e8d8b0', accent: '#c0473f', surface: 'dark', halo: '#0c0806', cart: ['#1a120c', '#8a6a3a'],
    ...tunnels(MATTER.stacks),
    housing: () => {
      const oak = ['#140c08', '#5a3a26', '#4a2f1f', '#3a2418', '#2a1a12'];
      const books = ['#7a2a24', '#2f4a5a', '#6a5a2a', '#3a2a4a', '#5a3a1a', '#2a4a3a', '#8a6a3a', '#4a2030'];
      return frame({ t: 12, r: 6, b: 8, l: 6, e: 16, sides: {
        top: [oak[0], oak[1], ...Array(8).fill((a, d) => { const b = books[Math.floor(a / 2) % 8 + (a % 16 < 2 ? 0 : 0)]; const w = (a % 2 === 0) ? b : b; return d === 3 && hash(a >> 1, 1, 9) < .4 ? oak[3] : (a % 2 === 1 && d > 2 && d < 9) ? w : (d >= 3 && d < 10 ? b : oak[2]); }), oak[0], '#0a0605'],
        left: [oak[0], oak[1], oak[2], oak[3], oak[4], '#0a0605'], right: [oak[0], oak[4], oak[3], oak[3], oak[4], '#2a1a12'],
        bottom: [oak[0], oak[4], oak[3], oak[2], oak[2], oak[3], oak[4], '#2a1a12'] } });
    },
    back: () => img(64, 64, g => {
      for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) {
        const shelf = y % 32 >= 29, spine = Math.floor(x / 3), h = hash(spine, y >> 5, 5);
        const top = 6 + Math.floor(h * 8);
        put(g, x, y, shelf ? '#1c120c' : (y % 32) < top ? '#0e0a0a' : x % 3 === 2 ? '#120c0c' : ['#2a1614', '#1a2026', '#26200f', '#1e1424', '#24180e'][Math.floor(h * 5)]);
      }
    }),
    dust: { c: '#e8d29a', dir: 1 },
  };

  /* ---------- II. The Bindery: the map tooled into a leather cover ---------- */
  F[2] = {
    name: 'The Bindery', map: 'The passages as tooled', light: '#f0a040',
    idea: 'The ways are cut into a book’s cover: oxblood leather for rock, gilt at every edge, the way you went picked out in gold, a gilt fillet round it all. The board is framed like the same binding.',
    ink: '#f0d98c', lab: '#f0d8a8', accent: '#f0d98c', surface: 'dark', halo: '#2a0c06', cart: ['#3a120c', '#c89c48'],
    ...tunnels(MATTER.leather),
    housing: () => frame({ t: 9, r: 9, b: 9, l: 9, e: 8, sides: (() => {
      const L = ['#1a0604', '#6a2a1c', '#5a2216', '#5a2216', (a) => a % 2 ? '#d8b35e' : '#a07a30', '#5a2216', '#4a1a12', '#3a120c', '#0a0302'];
      return { top: L, left: L, right: ['#1a0604', '#3a120c', '#4a1a12', '#4a1a12', (a) => a % 2 ? '#c89c48' : '#8a6326', '#4a1a12', '#4a1a12', '#5a2216', '#6a2a1c'], bottom: ['#1a0604', '#3a120c', '#4a1a12', '#4a1a12', (a) => a % 2 ? '#c89c48' : '#8a6326', '#4a1a12', '#4a1a12', '#5a2216', '#6a2a1c'] };
    })(), corner: (g, W, H) => {
      for (const [fx, fy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) for (let y = 0; y < 9; y++) for (let x = 0; x < 9 - y; x++)
        put(g, fx ? W - 1 - x : x, fy ? H - 1 - y : y, x + y > 7 ? '#5c3f16' : (x === 0 || y === 0) ? '#140c06' : (x + y < 4 ? '#f0d98c' : '#c89c48'));
    } }),
    back: () => img(64, 64, g => {
      for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) {
        const band = Math.floor(y / 4), h = hash(band, x >> 4, 7), shelf = y % 32 > 29;
        put(g, x, y, shelf ? '#120806' : (y % 4 === 3) ? '#1e140e' : h < .5 ? '#2e241a' : h < .8 ? '#3a2e20' : '#2a1410');
      }
      for (let y = 0; y < 64; y++) { put(g, 40, y, '#140a08'); put(g, 41, y, '#140a08'); }
    }),
    dust: { c: '#d8c8a0', dir: 1 },
  };

  /* ---------- III. The Drowned Chapel: soundings of a flooded nave ---------- */
  F[3] = {
    name: 'The Drowned Chapel', map: 'The passages as flooded', light: '#7fd0c8',
    idea: 'The chapel’s passages, cut through black stone and flooded: water in every way, moss at the edges, stepping stones where you went, drowned graves in the walls. The board is wet stone with the tide at its rim, and the Eye in the Wall.',
    ink: '#cfe8e0', lab: '#bfe2da', accent: '#7fd0c8', surface: 'dark', eye: true, halo: '#061418', cart: ['#0b1f26', '#4a6a64'],
    ...tunnels(MATTER.drowned),
    housing: () => frame({ t: 8, r: 8, b: 9, l: 8, e: 8, sides: (() => {
      const st = (a, d) => (a % 8 === 0 && d > 1 && d < 6) ? '#1a2624' : d === 1 ? '#7e8f88' : hash(a, d, 9) < .2 ? '#2f5e3f' : '#55665f';
      const sd = (a, d) => (a % 8 === 0 && d > 1 && d < 6) ? '#141e1c' : d === 1 ? '#2a3834' : hash(a, d, 7) < .2 ? '#1f3b2c' : '#3a4a44';
      return { top: ['#061418', st, st, st, st, st, '#1d4d57', '#0b1f26'], left: ['#061418', st, st, st, st, st, '#1d4d57', '#0b1f26'],
        right: ['#061418', sd, sd, sd, sd, sd, '#17444f', '#0b1f26'], bottom: ['#061418', '#061418', sd, sd, sd, sd, sd, '#2a6f78', '#0b1f26'] };
    })() }),
    back: () => img(48, 450, g => {
      for (let y = 0; y < 450; y++) for (let x = 0; x < 48; x++) {
        const inArch = x > 10 && x < 38 && y > 70 && y < 300 && (y > 110 || Math.hypot(x - 24, (y - 110) * 1.1) < 14 + (y > 96 ? 0 : 0) && Math.abs(x - 24) < 14 - (110 - y) * .35);
        const water = y > 330;
        let c = water ? ((y + Math.floor(Math.sin(x / 5) * 2)) % 9 === 0 ? '#12343c' : '#071419') : inArch ? (hash(x >> 2, y >> 3, 2) < .5 ? '#0c1a1e' : '#0a1619') : ((y % 12 === 0 || (x + (Math.floor(y / 12) % 2) * 8) % 16 === 0) ? '#0a0d10' : '#141a1d');
        if (water && y < 345 && hash(x, y, 6) < .2) c = '#1d4d57';
        put(g, x, y, c);
      }
    }),
    dust: { c: '#7fd0c8', dir: 1, drip: true },
  };

  /* ---------- IV. The Salt Catacombs: the passages as they were dug ---------- */
  F[4] = {
    name: 'The Salt Catacombs', map: 'The passages as dug', light: '#e8ecf0',
    idea: 'No paper here: the map is the rock itself, the ways cut through it as tunnels crusted with salt, the rooms as chambers lined with burial niches. The board is a salt floor in a frame of rough-cut stone.',
    ink: '#f2f0e6', lab: '#e4e2d8', accent: '#f2f0e6', surface: 'dark', halo: '#0c0b0f', cart: ['#18171c', '#8a8692'],
    ...tunnels(MATTER.salt),
    housing: () => frame({ t: 9, r: 9, b: 10, l: 9, e: 12, sides: (() => {
      const rock = lit => (a, d, x, y) => { const h = hash(x >> 1, y >> 1, 12); return d === 0 ? '#0a0a0c' : hash(x, y, 3) < .1 ? '#f2f0e6' : h < .35 ? (lit ? '#6a6672' : '#34313a') : h < .7 ? (lit ? '#55525c' : '#2a2830') : (lit ? '#7a7682' : '#3a3740'); };
      return { top: Array(8).fill(rock(1)).concat(['#0c0b0f']), left: Array(8).fill(rock(1)).concat(['#0c0b0f']), right: Array(8).fill(rock(0)).concat(['#3a3740']), bottom: Array(9).fill(rock(0)).concat(['#3a3740']) };
    })(), corner: (g, W, H) => {
      const sk = ['.xxx.', 'xxxxx', 'x.x.x', 'xxxxx', '.x.x.'];
      for (const [cx, cy] of [[2, 2], [W - 7, 2], [2, H - 8], [W - 7, H - 8]]) for (let y = 0; y < 5; y++) for (let x = 0; x < 5; x++) put(g, cx + x, cy + y, sk[y][x] === 'x' ? '#d8d2c4' : '#0c0b0f');
    } }),
    back: () => img(64, 64, g => {
      for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) {
        const row = Math.floor(y / 16), off = row % 2 ? 16 : 0, inN = ((x + off) % 32) > 4 && ((x + off) % 32) < 28 && (y % 16) > 3 && (y % 16) < 12;
        put(g, x, y, inN ? ((y % 16) === 4 ? '#060608' : '#0a0a0d') : (hash(x >> 1, y >> 1, 4) < .2 ? '#1e1d24' : '#18171d'));
        if (inN && (y % 16) === 9 && ((x + off) % 32) === 14) { put(g, x, y, '#4a4840'); put(g, x + 1, y, '#4a4840'); }
      }
    }),
    dust: { c: '#f2f0e6', dir: 1 },
  };

  /* ---------- V. The Tide Engine: a schematic of pipes on riveted plate ---------- */
  F[5] = {
    name: 'The Tide Engine', map: 'The ducts as laid', light: '#f08040',
    idea: 'The engine’s ducts, cut through riveted plate and lined with copper, vents in the iron, sparks where you went. The board is an iron deck in a girder frame with a steam line along its head.',
    ink: '#f0e0c8', lab: '#e8d4b8', accent: '#e8a060', surface: 'dark', halo: '#0c0d10', cart: ['#15161b', '#b8692e'],
    ...tunnels(MATTER.iron),
    housing: () => frame({ t: 12, r: 8, b: 8, l: 8, e: 12, sides: (() => {
      const ir = (lit) => (a, d) => (a % 12 === 6 && d === 3) ? '#7a7e88' : (a % 12 === 7 && d === 4) ? '#0c0d10' : d === 1 ? (lit ? '#5a5e68' : '#16171c') : (lit ? '#3a3d45' : '#24262c');
      return { top: ['#08090b', '#5a5e68', '#3a3d45', '#3a3d45', '#08090b', '#6a3418', '#e8a060', '#b8692e', '#b8692e', '#6a3418', '#08090b', '#16171c'],
        left: ['#08090b', ir(1), ir(1), ir(1), ir(1), ir(1), '#08090b', '#16171c'], right: ['#08090b', ir(0), ir(0), ir(0), ir(0), ir(0), '#08090b', '#2a2c32'], bottom: ['#08090b', ir(0), ir(0), ir(0), ir(0), ir(0), '#08090b', '#2a2c32'] };
    })() }),
    back: () => img(64, 64, g => {
      for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) {
        const pipe = x >= 44 && x < 52, riv = (x % 32 === 4) && (y % 8 === 4);
        put(g, x, y, pipe ? (x === 44 ? '#5a3a24' : x === 51 ? '#1a0e08' : (y % 32 < 2 ? '#2a1a10' : '#3a2416')) : riv ? '#3a3c44' : (y % 32 === 0 || x % 32 === 0) ? '#0c0d10' : '#15161b');
      }
    }),
    dust: { c: '#a8a8b0', dir: -1 },
  };

  /* ---------- VI. The Sleeper’s Vault: what sleeps, and where ---------- */
  F[6] = {
    name: 'The Sleeper’s Vault', map: 'What sleeps, and where', light: '#c070e0',
    idea: 'The last floor is alive: the ways are hollow veins through its flesh, lined with membrane, and closed eyes sit in the walls. The board is flesh-stone in a rim of the same membrane, with eyes in its corners.',
    ink: '#f0d0e8', lab: '#e8c0dc', accent: '#f080b0', surface: 'dark', halo: '#1a0614', cart: ['#260c20', '#9a3a6a'],
    ...tunnels(MATTER.flesh),
    housing: () => frame({ t: 9, r: 9, b: 10, l: 9, e: 16, sides: (() => {
      const fl = lit => (a, d, x, y) => { if (d === 0) return '#12040e'; const v = Math.abs(((a * 7 + d * 3) % 16) - 8) < 1; return v ? (lit ? '#9a3a6a' : '#6a1a44') : hash(x >> 1, y >> 1, 6) < .3 ? (lit ? '#5a2450' : '#3a1030') : (lit ? '#4a1a42' : '#30102a'); };
      return { top: Array(8).fill(fl(1)).concat(['#12040e']), left: Array(8).fill(fl(1)).concat(['#12040e']), right: Array(8).fill(fl(0)).concat(['#4a1a42']), bottom: Array(9).fill(fl(0)).concat(['#4a1a42']) };
    })(), corner: (g, W, H) => {
      const eye = ['.xxxxx.', 'xwwpwwx', '.xxxxx.'];
      for (const [cx, cy] of [[1, 3], [W - 8, 3], [1, H - 7], [W - 8, H - 7]]) for (let y = 0; y < 3; y++) for (let x = 0; x < 7; x++) {
        const ch = eye[y][x]; if (ch !== '.') put(g, cx + x, cy + y, ch === 'x' ? '#12040e' : ch === 'w' ? '#e8d8c8' : '#b8323a');
      }
    } }),
    back: () => img(64, 64, g => {
      for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) { const h = hash(x >> 3, y >> 3, 8); put(g, x, y, h < .3 ? '#1a0816' : '#200a1c'); }
      for (let i = 0; i < 6; i++) { let x = hash(i, 1, 2) * 64, y = 0, a = Math.PI / 2; for (let k = 0; k < 80; k++) { put(g, Math.round(x) & 63, Math.round(y) & 63, '#3a1030'); a += (hash(i, k, 3) - .5) * .5; x += Math.cos(a); y += Math.sin(a); } }
      const eye = ['.xxx.', 'xwpwx', '.xxx.'];
      for (let y = 0; y < 3; y++) for (let x = 0; x < 5; x++) { const ch = eye[y][x]; if (ch !== '.') put(g, 40 + x, 20 + y, ch === 'x' ? '#0e030a' : ch === 'w' ? '#6a5a5a' : '#6a1a2a'); }
    }),
    dust: { c: '#d070c0', dir: -1 },
  };

  // Every floor's CSS block, and its map drawn for a given run state.
  const cache = {};
  function css(n) {
    const f = F[n], sel = `.dv[data-floor="${n}"]`;
    const back = f.back(), hous = f.housing();
    const nodes = {};
    for (const st of ['lock', 'open', 'done', 'here']) nodes[st] = f.node(st, false);
    const boss = f.node('open', true);
    const out = [`--fl-back:url(${back.url}) 0 0 / ${back.w * 2}px ${back.h * 2}px repeat`, `--fl-housing:${bi(hous)}`, `--fl-housing-bw:${bw(hous)}`,
      `--fl-light:${f.light}`, `--fl-halo:${f.halo}`, `--fl-cart:${f.cart[0]}`, `--fl-cart-line:${f.cart[1]}`, `--fl-ink:${f.ink}`, `--fl-lab:${f.lab}`, `--fl-accent:${f.accent}`, `--fl-dust:${f.dust.c}`, `--fl-dir:${f.dust.dir}`];
    for (const [k, v] of Object.entries(nodes)) out.push(`--fl-node-${k}:url(${v.url})`, `--fl-node-${k}-w:${v.w * 2}px`);
    out.push(`--fl-node-boss:url(${boss.url})`, `--fl-node-boss-w:${boss.w * 2}px`);
    return `${sel}{${out.join(';')}}`;
  }
  function mapUrl(n, map) {
    const k = n + ':' + JSON.stringify(map.rows.map(r => r.map(x => [x.id, x.done, x.here, x.open])));
    if (cache[k]) return cache[k];
    const g = grid(MW, MH); F[n].drawMap(g, map);
    return (cache[k] = url(g));
  }
  root.UIFLOOR = { F, css, mapUrl, layout, MW, MH, ids: [1, 2, 3, 4, 5, 6] };
})(typeof self !== 'undefined' ? self : this);
