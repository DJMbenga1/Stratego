/* UI directions prototype: the six floors, each its own place. A floor brings its own map (what the map is
 * drawn as), its battlefield (ground, blocks, the housing round the board), a backdrop, a light and its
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

  const F = {};

  /* ---------- I. The Marrow Collection: a plan of the stacks on cartridge paper ---------- */
  F[1] = {
    name: 'The Marrow Collection', map: 'A plan of the stacks', light: '#f2c070',
    idea: 'An architect’s plan of the library on yellowed cartridge paper: shelf ranges hatched in sepia, the way between them ruled in red ink. The board is the reading room’s parquet, boxed in a bookcase.',
    ink: '#3b2a1c', lab: '#4a3220', accent: '#a3342f', surface: 'light', halo: '#e2d3ac', cart: ['#e9dcb8', '#3b2a1c'],
    drawMap(g, map) {
      rect(g, 0, 0, MW, MH, '#d8c79c');
      for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) { const h = hash(x, y, 11); if (h < .06) put(g, x, y, '#cdbb8e'); else if (h > .985) put(g, x, y, '#e6d8b2'); }
      // the grid of the plan
      for (let y = 6; y < MH; y += 12) for (let x = 0; x < MW; x++) if (x % 2 === 0) put(g, x, y, '#cbb98c');
      // shelf ranges, hatched: long ranges between the rows of rooms, kept clear of the rooms themselves
      const P0 = layout(map), near = (x, y) => Object.values(P0).some(([px, py]) => (Math.abs(px - x) < 32 && Math.abs(py - y) < 24) || (Math.abs(px - x) < 62 && y - py > 4 && y - py < 28));
      for (let ry = 16; ry < MH - 60; ry += 20) for (let rx = 10; rx < MW - 40; rx += 46) {
        if (hash(rx, ry, 3) < .35 || near(rx + 17, ry + 3)) continue;
        for (let y = ry; y < ry + 7; y++) for (let x = rx; x < rx + 34; x++) {
          const edge = y === ry || y === ry + 6 || x === rx || x === rx + 33;
          put(g, x, y, edge ? '#9a7a52' : (x % 4 === 0 ? '#b69768' : null));
        }
      }
      // the apse of the reading room round the master
      const pos = layout(map), E = edges(map);
      for (const e of E) { const pts = ortho(pos[e.a], pos[e.b]); for (const [x, y] of pts) dot(g, x, y, 3, '#d8c79c'); }
      for (const e of E) {
        const pts = ortho(pos[e.a], pos[e.b]);
        pts.forEach(([x, y], i) => {
          if (e.taken) { put(g, x, y, '#a3342f'); put(g, x + 1, y, '#a3342f'); }
          else if (e.next) { if (i % 4 < 3) { put(g, x, y, '#a3342f'); } }
          else if (i % 4 < 2) put(g, x, y, '#6b4e30');
        });
      }
      // a scale bar and a north arrow
      for (let x = 16; x < 96; x++) { put(g, x, MH - 14, '#3b2a1c'); if (x % 20 < 10) put(g, x, MH - 13, '#3b2a1c'); }
      for (const x of [16, 36, 56, 76, 96]) { put(g, x, MH - 16, '#3b2a1c'); put(g, x, MH - 15, '#3b2a1c'); }
      for (let i = 0; i < 9; i++) { put(g, MW - 22, MH - 40 + i, '#3b2a1c'); if (i < 4) { put(g, MW - 22 - i, MH - 40 + i, '#3b2a1c'); put(g, MW - 22 + i, MH - 40 + i, '#3b2a1c'); } }
    },
    node(state, boss) {
      const R = boss ? 17 : 11, S = R * 2 + 4;
      return img(S, S, g => {
        ellipse(g, S / 2, S / 2, R, R, (x, y, d) => d > .78 ? (state === 'open' || state === 'here' ? '#a3342f' : '#3b2a1c') : d > .62 ? '#e9dcb8' : state === 'done' ? '#c9b48a' : state === 'here' ? '#e9c9a0' : '#e9dcb8');
        if (state === 'done') for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) if ((x - y) % 4 === 0 && get(g, x, y) === '#c9b48a') put(g, x, y, '#b39c70');
      });
    },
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
    name: 'The Bindery', map: 'Tooled into the bindery’s leather', light: '#f0a040',
    idea: 'The floor is laid out on a book’s cover: oxblood leather, the ways blind-tooled into it, the way you took picked out in gilt, rooms set as brass bosses. The board is framed like the same binding.',
    ink: '#f0d98c', lab: '#f0d8a8', accent: '#f0d98c', surface: 'dark', halo: '#2a0c06', cart: ['#3a120c', '#c89c48'],
    drawMap(g, map) {
      for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) {
        const h = hash(x >> 1, y >> 1, 21), h2 = hash(x, y, 4);
        put(g, x, y, h < .18 ? '#4a1a12' : h > .86 ? '#6a2a1c' : h2 < .05 ? '#3a120c' : '#5a2216');
      }
      // gilt fillets round the edge, and blind-tooled ones inside them
      for (let i = 0; i < MW; i++) for (const y of [8, MH - 9]) { put(g, i, y, i % 2 ? '#d8b35e' : '#a07a30'); }
      for (let j = 0; j < MH; j++) for (const x of [8, MW - 9]) { put(g, x, j, j % 2 ? '#d8b35e' : '#a07a30'); }
      for (let i = 14; i < MW - 14; i++) { put(g, i, 14, '#3a120c'); put(g, i, 15, '#7a3a26'); put(g, i, MH - 15, '#3a120c'); put(g, i, MH - 14, '#7a3a26'); }
      for (let j = 14; j < MH - 14; j++) { put(g, 14, j, '#3a120c'); put(g, 15, j, '#7a3a26'); put(g, MW - 15, j, '#3a120c'); put(g, MW - 14, j, '#7a3a26'); }
      // brass corner pieces
      for (const [cx, cy, fx, fy] of [[0, 0, 1, 1], [MW - 1, 0, -1, 1], [0, MH - 1, 1, -1], [MW - 1, MH - 1, -1, -1]])
        for (let y = 0; y < 22; y++) for (let x = 0; x < 22 - y; x++) put(g, cx + x * fx, cy + y * fy, x + y > 19 ? '#5c3f16' : (x < 2 || y < 2) ? '#f0d98c' : '#c89c48');
      const pos = layout(map);
      for (const e of edges(map)) {
        const pts = line(pos[e.a][0], pos[e.a][1], pos[e.b][0], pos[e.b][1]);
        pts.forEach(([x, y], i) => {
          if (e.taken) { if (i % 3 === 0) { put(g, x, y, '#f0d98c'); put(g, x + 1, y, '#c89c48'); put(g, x, y + 1, '#8a6326'); } }
          else { put(g, x, y, '#2e0e08'); put(g, x + 1, y + 1, '#7e3e28'); if (e.next && i % 3 === 0) put(g, x, y, '#c89c48'); }
        });
      }
    },
    node(state, boss) {
      const R = boss ? 17 : 11, S = R * 2 + 4;
      const M = state === 'lock' ? ['#2a1a0a', '#5c3f16', '#7a5a2a', '#9a7a3a'] : ['#140c06', '#8a6326', '#c89c48', '#f0d98c'];
      return img(S, S, g => {
        ellipse(g, S / 2 + 1, S / 2 + 1, R, R, '#2a0c06');
        ellipse(g, S / 2, S / 2, R, R, (x, y, d, dx, dy) => d > .82 ? M[0] : (dx + dy < -.7 ? M[3] : dx + dy > .6 ? M[1] : M[2]));
        if (state === 'open' || state === 'here') ellipse(g, S / 2, S / 2, R + 2, R + 2, (x, y, d) => d > .86 ? '#f0d98c' : null);
        ellipse(g, S / 2, S / 2, R - 3, R - 3, (x, y, d) => d > .8 ? M[1] : null);
      });
    },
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
    name: 'The Drowned Chapel', map: 'Soundings of the nave', light: '#7fd0c8',
    idea: 'A sounding chart of the flooded nave: black water, two rows of pillars, the apse at the foot where the master waits. The ways are stepping stones. The board is wet stone with the tide at its rim, and the Eye in the Wall.',
    ink: '#cfe8e0', lab: '#bfe2da', accent: '#7fd0c8', surface: 'dark', eye: true, halo: '#061418', cart: ['#0b1f26', '#4a6a64'],
    drawMap(g, map) {
      for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) {
        const w = (y + Math.floor(Math.sin(x / 9) * 2)) % 7 === 0 && hash(x >> 2, y, 3) < .5;
        put(g, x, y, w ? '#1d4d57' : hash(x, y, 8) < .03 ? '#12343c' : '#0b1f26');
      }
      // pillars down the nave
      for (let y = 40; y < MH - 80; y += 46) for (const x of [11, MW - 12]) {
        ellipse(g, x + 2, y + 2, 9, 9, '#061418');
        ellipse(g, x, y, 9, 9, (xx, yy, d, dx, dy) => d > .75 ? '#22302e' : dx + dy < -.4 ? '#7e8f88' : '#55665f');
        for (let r = 12; r < 15; r++) for (let a = 0; a < 40; a++) { const t = a / 40 * Math.PI * 2; if (a % 3) put(g, Math.round(x + Math.cos(t) * r), Math.round(y + Math.sin(t) * r * .8), '#1d4d57'); }
      }
      // the apse: a half-round of stone floor at the foot
      ellipse(g, MW / 2, MH - 30, 74, 44, (x, y, d) => y < MH - 64 ? null : d > .9 ? '#22302e' : hash(x >> 2, y >> 2, 6) < .5 ? '#3a4a44' : '#34433e');
      const pos = layout(map);
      for (const e of edges(map)) {
        const pts = line(pos[e.a][0], pos[e.a][1], pos[e.b][0], pos[e.b][1]);
        pts.forEach(([x, y], i) => {
          if (i % 7 !== 3) return;
          const c = e.taken ? ['#8fa89a', '#c4d6ca', '#4a5f55'] : e.next ? ['#6b8a7e', '#a8c8b8', '#2f4a42'] : ['#3f524a', '#5e7468', '#1f2e2a'];
          rect(g, x - 2, y - 1, 4, 3, c[0]); rect(g, x - 2, y - 1, 4, 1, c[1]); rect(g, x - 2, y + 2, 4, 1, c[2]);
          if (e.taken && i % 14 === 3) put(g, x - 1, y, '#4f8a4f');
        });
      }
    },
    node(state, boss) {
      const R = boss ? 17 : 11, S = R * 2 + 6;
      return img(S, S, g => {
        ellipse(g, S / 2, S / 2 + 2, R + 2, R * .8 + 2, (x, y, d) => d > .8 ? '#1d4d57' : null);
        ellipse(g, S / 2, S / 2, R, R * .86, (x, y, d, dx, dy) => d > .8 ? '#1a2624' : dx + dy < -.5 ? (state === 'lock' ? '#56665f' : '#9fb4a8') : hash(x >> 1, y >> 1, 4) < .3 ? '#3a4a44' : (state === 'lock' ? '#3a4a44' : '#5a6e64'));
        if (state === 'open' || state === 'here') ellipse(g, S / 2, S / 2, R + 2, R * .86 + 2, (x, y, d) => d > .85 ? '#7fd0c8' : null);
      });
    },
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
    drawMap(g, map) {
      for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) { const h = hash(x >> 2, y >> 2, 31), h2 = hash(x, y, 2); put(g, x, y, h < .3 ? '#18171c' : h > .8 ? '#24222a' : h2 < .04 ? '#2e2c34' : '#1e1d23'); }
      // niches in the rock
      for (let i = 0; i < 26; i++) {
        const x = Math.floor(hash(i, 1, 5) * (MW - 30)) + 10, y = Math.floor(hash(i, 2, 5) * (MH - 40)) + 10;
        rect(g, x, y, 12, 5, '#0c0b0f'); rect(g, x, y + 5, 12, 1, '#3a3842'); if (hash(i, 3, 5) < .5) { put(g, x + 3, y + 2, '#bfbab0'); put(g, x + 4, y + 2, '#bfbab0'); put(g, x + 3, y + 3, '#7a766e'); }
      }
      const pos = layout(map), E = edges(map);
      const carve = (pts, w, col) => pts.forEach(([x, y], i) => { const r = w + (hash(x >> 1, y >> 1, 3) < .3 ? 1 : 0); for (let j = -r; j <= r; j++) for (let k = -r; k <= r; k++) if (j * j + k * k <= r * r) put(g, x + j, y + k, col); });
      for (const e of E) carve(line(pos[e.a][0], pos[e.a][1], pos[e.b][0], pos[e.b][1]), 5, '#d8d6cc');   // salt crust at the edge
      for (const e of E) carve(line(pos[e.a][0], pos[e.a][1], pos[e.b][0], pos[e.b][1]), 4, e.taken ? '#5c5864' : e.next ? '#4a4652' : '#3a3740');
      for (const e of E) for (const [x, y] of line(pos[e.a][0], pos[e.a][1], pos[e.b][0], pos[e.b][1])) if (hash(x, y, 9) < .08) put(g, x + (hash(x, y, 1) < .5 ? 3 : -3), y, '#f2f0e6');
      for (const e of E) if (e.taken) line(pos[e.a][0], pos[e.a][1], pos[e.b][0], pos[e.b][1]).forEach(([x, y], i) => { if (i % 6 === 0) { put(g, x - 1, y, '#8a8692'); } if (i % 6 === 3) put(g, x + 1, y, '#8a8692'); });
    },
    node(state, boss) {
      const R = boss ? 18 : 12, S = R * 2 + 6;
      return img(S, S, g => {
        ellipse(g, S / 2, S / 2, R + 2, R + 2, (x, y) => hash(x, y, 4) < .7 ? '#d8d6cc' : null);
        ellipse(g, S / 2, S / 2, R, R, (x, y, d) => d > .7 ? '#2a2830' : state === 'lock' ? '#3a3740' : state === 'done' ? '#4a4652' : '#5c5864');
        for (let i = 0; i < 8; i++) { const t = i / 8 * Math.PI * 2, x = Math.round(S / 2 + Math.cos(t) * (R - 3)), y = Math.round(S / 2 + Math.sin(t) * (R - 3)); put(g, x, y, '#141317'); put(g, x + 1, y, '#141317'); }
        if (state === 'open' || state === 'here') ellipse(g, S / 2, S / 2, R + 3, R + 3, (x, y, d) => d > .88 ? '#f2f0e6' : null);
      });
    },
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
    name: 'The Tide Engine', map: 'Schematic of the engine', light: '#f08040',
    idea: 'A machinist’s schematic on riveted iron: the ways are pipes, copper where you have been and verdigris where you have not; the rooms are gauges. The board is an iron deck in a girder frame with a steam line along its head.',
    ink: '#f0e0c8', lab: '#e8d4b8', accent: '#e8a060', surface: 'dark', halo: '#0c0d10', cart: ['#15161b', '#b8692e'],
    drawMap(g, map) {
      for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) {
        const seamX = x % 70 === 0, seamY = y % 62 === 0, riv = (x % 70 === 5 || x % 70 === 65) && y % 12 === 6 || (y % 62 === 5 || y % 62 === 57) && x % 12 === 6;
        put(g, x, y, seamX || seamY ? '#121318' : riv ? '#4a4e58' : hash(x, y, 5) < .05 ? '#262830' : '#1e2026');
        if (riv) put(g, x + 1, y + 1, '#0c0d10');
      }
      // chalk measurements that do not agree
      for (let i = 0; i < 6; i++) { const x = 20 + Math.floor(hash(i, 4, 1) * (MW - 80)), y = 20 + Math.floor(hash(i, 5, 1) * (MH - 60)); for (let k = 0; k < 18; k++) if (hash(k, i, 2) < .7) put(g, x + k, y + (k % 5 === 0 ? 1 : 0), '#6a6c72'); }
      const pos = layout(map);
      for (const e of edges(map)) {
        const pts = ortho(pos[e.a], pos[e.b]);
        const c = e.taken ? ['#6a3418', '#b8692e', '#e8a060'] : e.next ? ['#24443c', '#3f6e62', '#8fc0ae'] : ['#1a2a26', '#2c4a42', '#4a6e62'];
        pts.forEach(([x, y], i) => {
          const vert = pts[i + 1] ? pts[i + 1][0] === x : pts[i - 1] && pts[i - 1][0] === x;
          for (let k = -2; k <= 2; k++) { const col = k === -2 ? c[2] : k === 2 ? c[0] : c[1]; vert ? put(g, x + k, y, col) : put(g, x, y + k, col); }
          if (i % 18 === 9) for (let k = -3; k <= 3; k++) { vert ? (put(g, x + k, y, c[2]), put(g, x + k, y + 1, c[0])) : (put(g, x, y + k, c[2]), put(g, x + 1, y + k, c[0])); }
        });
      }
    },
    node(state, boss) {
      const R = boss ? 17 : 11, S = R * 2 + 4;
      return img(S, S, g => {
        const live = state !== 'lock';
        ellipse(g, S / 2, S / 2, R, R, (x, y, d, dx, dy) => d > .86 ? (live ? '#c89c48' : '#5c4a2a') : d > .72 ? (dx + dy < 0 ? '#f0d98c' : '#8a6326') : '#e8dcc0');
        for (let i = 0; i < 10; i++) { const t = (i / 10) * Math.PI * 1.6 + Math.PI * .7; put(g, Math.round(S / 2 + Math.cos(t) * (R - 5)), Math.round(S / 2 + Math.sin(t) * (R - 5)), '#3a3020'); }
        const t = state === 'done' ? Math.PI * 2.2 : state === 'lock' ? Math.PI * .75 : Math.PI * 1.6;
        for (let k = 0; k < R - 5; k++) put(g, Math.round(S / 2 + Math.cos(t) * k), Math.round(S / 2 + Math.sin(t) * k), state === 'here' || state === 'open' ? '#b8323a' : '#2a2020');
      });
    },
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
    idea: 'The last floor is alive. The map is a membrane: the ways are veins, the rooms closed eyes, the master its heart. The board is flesh-stone in a rim of the same membrane, with eyes in its corners.',
    ink: '#f0d0e8', lab: '#e8c0dc', accent: '#f080b0', surface: 'dark', halo: '#1a0614', cart: ['#260c20', '#9a3a6a'],
    drawMap(g, map) {
      for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) { const h = hash(x >> 3, y >> 3, 41), h2 = hash(x >> 1, y >> 1, 3); put(g, x, y, h < .3 ? '#260c20' : h > .75 ? '#3a1430' : h2 < .1 ? '#2e1028' : '#301229'); }
      for (let i = 0; i < 40; i++) {   // capillaries
        let x = hash(i, 1, 7) * MW, y = hash(i, 2, 7) * MH, a = hash(i, 3, 7) * 6.3;
        for (let k = 0; k < 30; k++) { put(g, Math.round(x), Math.round(y), '#4a1a3e'); a += (hash(i, k, 9) - .5) * .8; x += Math.cos(a); y += Math.sin(a); }
      }
      const pos = layout(map);
      edges(map).forEach((e, n) => {
        const pts = wavy(pos[e.a], pos[e.b], 5, n);
        const c = e.taken ? ['#4a0a1c', '#9a1a3a', '#e05a7a'] : e.next ? ['#3a0e30', '#7a2a6a', '#c06aa8'] : ['#2a0c24', '#4e1a44', '#7a3a6a'];
        pts.forEach(([x, y]) => { put(g, x - 1, y, c[2]); put(g, x, y, c[1]); put(g, x + 1, y, c[1]); put(g, x, y + 1, c[0]); put(g, x + 2, y, c[0]); });
      });
    },
    node(state, boss) {
      const R = boss ? 18 : 11, S = R * 2 + 4;
      return img(S, S, g => {
        ellipse(g, S / 2, S / 2, R, R * .72, (x, y, d, dx, dy) => d > .8 ? '#1a0614' : dy < -.2 ? '#7a3a6a' : '#5a2450');
        if (state === 'open' || state === 'here' || boss) { ellipse(g, S / 2, S / 2, R * .7, R * .38, (x, y, d) => d > .7 ? '#2a0a20' : '#e8d8c8'); ellipse(g, S / 2, S / 2, R * .3, R * .32, boss ? '#b8323a' : '#3a1030'); }
        else for (let x = -R + 3; x < R - 2; x++) put(g, Math.round(S / 2 + x), Math.round(S / 2 + Math.abs(x) * .12), '#1a0614');
        if (state === 'done') for (let x = -R + 3; x < R - 2; x += 3) put(g, Math.round(S / 2 + x), Math.round(S / 2 + 2), '#2a0a20');
      });
    },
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
