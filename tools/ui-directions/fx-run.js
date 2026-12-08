/* UI directions prototype: the animations away from the board: the HUD's meters, a mutation taking a piece, the
 * map's walk, the descent to the next floor, the expedition wheel, a rite read and a pact sealed. Same rules as
 * fx.js: pixel art at one logical pixel = 2 CSS px, whole frames, dithered light, frame(t) a pure function of t. */
(function (root) {
  'use strict';
  const FX = root.UIFX, X = FX.lib, B = root.UIFX_BOARD, D = root.UID, S = root.FD.Sprites, SCR = root.UISCREENS, FL = root.UIFLOOR, PX = root.PX;
  const { FPS, U, col, C, raster, rng, gauss, fr, ev, seq, box, L, spritePx, overlay, star } = X;
  const { el, place, hudSan, drawSprite, ring, shake } = B;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, k) => a + (b - a) * k;
  const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI'];
  const hex = c => { const m = c.match(/\d+/g); return m ? '#' + m.slice(0, 3).map(v => (+v).toString(16).padStart(2, '0')).join('') : c; };
  const kbd = k => `<kbd>${k}</kbd>`;
  const btn = (label, key, cls = '') => `<button class="btn ${cls}"><span>${label}</span>${key ? kbd(key) : ''}</button>`;
  const img = (name, cls = '') => `<img class="${cls}" src="${S.url(name) || ''}" alt="">`;
  const imgData = async url => { const im = new Image(); im.src = url; await im.decode(); const c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight; const x = c.getContext('2d'); x.drawImage(im, 0, 0); return { w: c.width, h: c.height, d: x.getImageData(0, 0, c.width, c.height).data }; };
  // A screen's images and fonts load after it is drawn (a font only one screen uses starts loading at its first layout),
  // and either can move what is measured: wait for both before measuring anything.
  async function settle(dv) {
    void dv.offsetHeight;
    await Promise.all([...dv.querySelectorAll('img')].map(i => i.decode().catch(() => {})));
    await document.fonts.ready; void dv.offsetHeight; await document.fonts.ready;
  }
  const pxAt = (I, x, y) => { const k = (y * I.w + x) * 4; return I.d[k + 3] < 128 ? 0 : ((255 << 24) | (I.d[k + 2] << 16) | (I.d[k + 1] << 8) | I.d[k]) >>> 0; };
  function wipe(e, s, len) {   // a title card: wiped open from the middle, held, wiped shut
    if (s < 0 || s >= len) { e.style.display = 'none'; return; }
    e.style.display = 'block';
    const ins = Math.max(seq(s, 0, [42, 30, 16, 0]), s > len - 4 / FPS ? seq(s, len - 4 / FPS, [8, 22, 36, 48]) : 0);
    e.style.clipPath = `inset(0 ${ins}% 0 ${ins}%)`;
  }
  const add = (id, def) => FX.add(id, def);
  // The sanity tube, and the points that fall off its end when it drops: each point a few chips of its fill.
  function tube(dv) {
    const t = dv.querySelector('.stat.san .tube');
    return { b: L(box(t, dv)), c: C(hex(getComputedStyle(t.querySelector('i')).backgroundColor)), max: D.hud.sanityMax };
  }
  function chips(O, T, n, s) {   // the n-th point (counting up from 0), s seconds after it was lost
    if (s < 0 || s > .5) return;
    const x0 = T.b.x + 1 + n / T.max * (T.b.w - 2), y0 = T.b.y + 2;
    for (let k = 0; k < 4; k++) O.rect(x0 + k % 2 * 3 - 2 + s * (k - 1.5) * 16, y0 + (k >> 1) * 3 + s * 24 + 200 * s * s, 3, 3, T.c, s > .35 ? .5 : 1);
  }

  /* ---------- the HUD: sanity and silver ---------- */
  add('meters', { group: 'Your army', name: 'Sanity and silver', dur: 4.4,
    note: 'Sanity drains a point at a time, each point falling off the tube. Crossing into Shaken (under a quarter) cracks the tube, shakes its icon and shows the state. Silver counts up coin by coin, each coin landing in the purse.',
    async make(dv) {
      SCR.render(dv, 'enamel', 3, 'fight'); await settle(dv);
      const O = overlay(dv), san = hudSan(dv), stat = dv.querySelector('.stat.san'), ico = stat.querySelector('.ico');
      const sil = dv.querySelector('.stat.sil'), silN = sil.querySelector('.num'), silI = sil.querySelector('.ico');
      const T = tube(dv), tb = T.b, sb = L(box(silI, dv));
      const tag = document.createElement('span'); tag.className = 'tag bad fxtag'; tag.textContent = 'Shaken'; dv.append(tag);
      const max = D.hud.sanityMax, from = 13, to = 9, step = .22, t0 = .5;
      const lostAt = i => t0 + i * step;            // the i-th point lost
      const coins = Array.from({ length: 15 }, (_, i) => ({ at: 2.2 + i * .07, x0: sb.cx - 70 + (i * 37) % 110, y0: sb.cy + 60 + (i * 13) % 24 }));
      const COIN = ['#0b0a0e', '#f6f4ee', '#c4c6d0', '#7a7e8c'];
      return { dur: 4.4, crop: () => ({ x: 0, y: 0, w: 760, h: 200 }), frame(t) {
        O.clear();
        const lost = Math.max(0, Math.min(from - to, Math.floor((t - t0) / step) + 1));
        const n = t < t0 ? from : from - lost;
        san(n);
        // each point falls off the end of the tube
        for (let i = 0; i < from - to; i++) chips(O, T, from - i - 1, t - lostAt(i));
        const shaken = n < max * .25, sk = t - lostAt(from - (Math.ceil(max * .25) - 1) - 1);
        place(tag, (tb.x + tb.w * .62) * U, (tb.y + tb.h / 2) * U, shaken, `scale(${seq(sk, 0, [1.5, 1.2, 1]) || 1})`);
        ico.style.transform = shaken && sk < 8 / FPS ? `translateX(${fr(sk) % 2 ? -2 : 2}px)` : '';
        if (shaken) {   // the crack, left in the tube
          const cx = tb.x + Math.round(tb.w * .12);
          [[0, 0], [1, 1], [0, 2], [-1, 3], [0, 4], [1, 5], [2, 6], [1, 7]].forEach(([dx, dy]) => { if (dy < tb.h) { O.px(cx + dx, tb.y + dy + 1, C('#0b0a0e')); O.px(cx + dx + 1, tb.y + dy + 1, C('#f6eed8'), .35); } });
          O.line(cx + 1, tb.y + 4, cx + 6, tb.y + 2, C('#0b0a0e'));
        }
        // silver: coins rise and drop into the purse; the count follows them
        let got = 0;
        for (const c of coins) {
          const s = t - c.at; if (s < 0) continue;
          const d = .32;
          if (s >= d) { got++; if (s < d + 3 / FPS) star(O, sb.cx, sb.cy, [2, 3, 1][fr(s - d)], C('#c4c6d0'), C('#ffffff')); continue; }
          const k = s / d, x = lerp(c.x0, sb.cx, k), y = lerp(c.y0, sb.cy, k) - Math.sin(k * Math.PI) * 30;
                    const edge = fr(s) % 4 === 2;   // the coin turns over as it flies: face, then edge
          for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) {
            if (edge ? Math.abs(i) > 1 : i * i + j * j > 11) continue;
            const rim = edge ? Math.abs(i) === 1 || Math.abs(j) === 3 : i * i + j * j > 6;
            O.px(x + i, y + j, C(rim ? COIN[0] : i + j < -1 ? COIN[1] : i + j > 1 ? COIN[3] : COIN[2]));
          }
        }
        silN.textContent = 64 + got;
        silI.style.transform = got && coins.some(c => t - c.at >= .32 && t - c.at < .32 + 2 / FPS) ? 'translateY(-2px)' : '';
        O.flush();
      } };
    } });

  /* ---------- a mutation takes a piece ---------- */
  add('mutation', { group: 'Your army', name: 'A mutation', dur: 3.6,
    note: 'Gills (steps onto water; it never draws back) takes your Sharpshooter: veins grow across its portrait, the figure ripples, gills open on its neck and the mutation’s tag is stamped onto its card.',
    async make(dv) {
      SCR.render(dv, 'enamel', 3, 'army');
      const O = overlay(dv), card = [...dv.querySelectorAll('.pcard')].find(c => c.querySelector('.ct').textContent === 'Sharpshooter');
      const sp = await spritePx('pp_grandarmy_assassin'), r = rng(23); await settle(dv);
      const art = card.querySelector('.cart'), im = art.querySelector('img'), ab = L(box(art, dv)), fb = L(box(im, dv));
      const tags = card.querySelector('.ctags'), tag = document.createElement('span'); tag.className = 'tag foe'; tag.textContent = 'Gills'; tags.append(tag);
      // veins: walks up from the art box's floor, branching
      const veins = [];
      for (let v = 0; v < 6; v++) {
        let x = ab.x + 2 + r() * (ab.w - 4), y = ab.y + ab.h - 2; const pts = [];
        for (let i = 0; i < 26; i++) {
          pts.push([Math.round(x), Math.round(y)]); x += gauss(r) * 1.2; y -= .8 + r() * .6;
          if (r() < .12) { const f = [], d = r() < .5 ? -1 : 1; let fx = x, fy = y; for (let j = 0; j < 8; j++) { f.push([Math.round(fx), Math.round(fy)]); fx += d * (.7 + r() * .5); fy -= .4 + r() * .4; } veins.push({ pts: f, at: v * .05 + i / 40, fork: true }); }
        }
        veins.push({ pts, at: v * .05 });
      }
      const gills = [[.42, .42], [.42, .5], [.42, .58]].map(([a, b]) => [fb.x + fb.w * a, fb.y + fb.h * b]);
      return { dur: 3.6, crop: () => { const b = box(card, dv); return { x: b.x - 200, y: b.y - 60, w: b.w + 400, h: b.h + 120 }; }, frame(t) {
        O.clear();
        const g = t - .3;
        for (const v of veins) {
          // the veins grow, then sink back into the figure: the tips first
          const n = g < v.at ? 0 : Math.floor(Math.min(v.pts.length, (g - v.at) * 40) * clamp(1 - (t - 2.3) / .6, 0, 1));
          for (let i = 0; i < n; i++) { const [x, y] = v.pts[i]; if (x < ab.x || x >= ab.x + ab.w || y < ab.y || y >= ab.y + ab.h) continue; O.px(x, y, C(i > n - 3 ? '#eab0a8' : '#b45a6a')); if (!v.fork) O.px(x + 1, y, C('#6a2a3a'), .7); }
        }
        const rip = t >= .8 && t < 1.9;
        im.style.visibility = rip ? 'hidden' : '';
        if (rip) {   // the figure ripples, row by row
          const w = Math.round(fb.w), h = Math.round(fb.h);
          for (let j = 0; j < h; j++) {
            const off = Math.round(Math.sin(j * .45 - fr(t) * 1.3) * (t < 1.6 ? 2 : 1));
            for (let i = 0; i < w; i++) { const sx = Math.floor(i * sp.w / w), sy = Math.floor(j * sp.h / h), k = (sy * sp.w + sx) * 4; if (sp.d[k + 3] > 128) O.px(fb.x + i + off, fb.y + j, PX.hash(i, j, fr(t)) < .12 ? C('#eab0a8') : ((255 << 24) | (sp.d[k + 2] << 16) | (sp.d[k + 1] << 8) | sp.d[k]) >>> 0); }
          }
        }
        if (t >= 1.7) gills.forEach(([x, y], i) => { if (t >= 1.7 + i * .08) { O.px(x, y, C('#6a2a3a')); O.px(x + 1, y, C('#b45a6a')); O.px(x + 2, y, C('#eab0a8')); } });
        if (t >= .8 && t < .8 + 3 / FPS) for (let i = 0; i < 4; i++) star(O, ab.x + [2, ab.w - 3, 2, ab.w - 3][i], ab.y + [2, 2, ab.h - 3, ab.h - 3][i], 2, C('#eab0a8'), C('#fff6e0'));
        const ts = t - 2.0;
        tag.style.display = ts >= 0 ? '' : 'none';
        tag.style.transform = ts >= 0 ? `scale(${seq(ts, 0, [1.6, 1.3, 1.1, 1])})` : '';
        card.style.transform = ts >= 0 && ts < 4 / FPS ? `translate(${[2, -2, 2, 0][fr(ts)]}px,0)` : '';
        O.flush();
      } };
    } });

  /* ---------- the map: the walk to the next room ---------- */
  add('walk', { group: 'Between fights', name: 'The map’s walk', floor: 3, dur: 3.4,
    note: 'Choosing a room carves the way to it in the floor’s matter (the stepping stones of Floor III; red ink, gilt, salt, iron or flesh on the others: pick a floor), the You plaque walks it, and the rooms beyond open one after the other.',
    async make(dv, o) {
      const n = o.floor || 3;
      SCR.render(dv, 'enamel', n, 'map');
      const map = D.map, pos = FL.layout(map);
      const m2 = JSON.parse(JSON.stringify(map)), all = m2.rows.flat(), byId = id => all.find(x => x.id === id);
      Object.assign(byId('e'), { here: false, done: true }); Object.assign(byId('h'), { here: true, done: true, open: false }); byId('i').open = false; byId('k').open = true; byId('l').open = true;
      const url0 = FL.mapUrl(n, map), url1 = FL.mapUrl(n, m2), after = await imgData(url1); await settle(dv);
      const O = overlay(dv), wrap = dv.querySelector('.mapwrap'), wb = L(box(wrap, dv));
      const nodes = {}; wrap.querySelectorAll('.node').forEach((e, i) => { nodes[map.rows.flat()[i].id] = e; });
      const cls0 = {}; for (const id in nodes) cls0[id] = nodes[id].className;
      const A = pos.e, Bp = pos.h, you = el(dv, 'fxyou', 'You'), lift = nodes.e.offsetHeight / 2 + 2 + you.offsetHeight / 2;
      const T0 = .4, T1 = 1.5;
      return { dur: 3.4, crop: () => { const b = box(wrap, dv); return { x: b.x - 20, y: b.y - 20, w: b.w + 40, h: b.h + 40 }; }, frame(t) {
        O.clear();
        const p = clamp((t - T0) / (T1 - T0), 0, 1), pq = Math.floor(p * 24) / 24, done = t >= T1 + .05;
        wrap.style.backgroundImage = `url(${done ? url1 : url0})`;
        if (!done && pq > 0) {   // carve: the after-map shows through along the way walked so far
          const ex = lerp(A[0], Bp[0], pq), ey = lerp(A[1], Bp[1], pq);
          const x0 = Math.floor(Math.min(A[0], ex) - 8), x1 = Math.ceil(Math.max(A[0], ex) + 8), y0 = Math.floor(Math.min(A[1], ey) - 8), y1 = Math.ceil(Math.max(A[1], ey) + 8);
          for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
            const vx = ex - A[0], vy = ey - A[1], l2 = vx * vx + vy * vy || 1, k = clamp(((x - A[0]) * vx + (y - A[1]) * vy) / l2, 0, 1);
            const d = Math.hypot(x - (A[0] + vx * k), y - (A[1] + vy * k));
            if (d > 7 || Math.hypot(x - A[0], y - A[1]) < 15 || Math.hypot(x - Bp[0], y - Bp[1]) < 15) continue;
            const c = pxAt(after, x, y); if (c) O.px(wb.x + x, wb.y + y, c);
          }
          for (let i = 0; i < 4; i++) O.px(wb.x + ex + gauss(rng(fr(t) * 7 + i)) * 4, wb.y + ey + gauss(rng(fr(t) * 5 + i)) * 4, C('#f2eee4'), .6);
        }
        // the rooms change state; the ones beyond open in turn, each with a ring
        for (const id in nodes) nodes[id].className = cls0[id];
        // the You plaque lifts off its room and walks the carving, bobbing a pixel with each step
        const walking = t >= T0 && !done;
        if (walking) nodes.e.className = cls0.e.replace('here', 'done');
        place(you, (wb.x + lerp(A[0], Bp[0], pq)) * U, (wb.y + lerp(A[1], Bp[1], pq)) * U - lift - (fr(t) % 4 < 2 ? 2 : 0), walking);
        if (done) {
          nodes.e.className = cls0.e.replace('here', 'done'); nodes.h.className = cls0.h.replace('open', 'here'); nodes.i.className = cls0.i.replace('open', 'lock');
          ['k', 'l'].forEach((id, j) => { const s = t - (T1 + .25 + j * .25); if (s >= 0) { nodes[id].className = cls0[id].replace('lock', 'open'); if (s < 6 / FPS) ring(O, wb.x + pos[id][0], wb.y + pos[id][1], 14 + fr(s) * 3, C(FL.F[n].accent), .8 - fr(s) * .1, 1); } });
        }
        O.flush();
      } };
    } });

  /* ---------- the descent ---------- */
  add('descent', { group: 'Between fights', name: 'The descent', floor: 3, dur: 3.8,
    note: 'Going down a floor: the old floor’s matter falls across the screen in columns, the new floor’s name is shown, and the matter falls away below to show the new floor. Pick a floor to see it leave that floor’s matter.',
    async make(dv, o) {
      const n = Math.min(5, o.floor || 3), to = n + 1;
      let shown = 0;
      const show = f => { if (shown === f) return; shown = f; SCR.render(dv, 'enamel', f, 'map'); dv.append(cv, title); };
      const cv = document.createElement('canvas'); cv.className = 'fxo'; cv.width = 720; cv.height = 450; const O = raster(cv);
      const title = document.createElement('div'); title.className = 'fxtitle'; title.innerHTML = `<b>Floor ${ROMAN[to - 1]}</b><span>${FL.F[to].name}</span>`;
      show(n);
      const rock = await imgData(FL.mapUrl(n, D.map)), band = 40, cw = 12, cols = Math.ceil(720 / cw);
      const delay = Array.from({ length: cols }, (_, i) => PX.hash(i, 3, 7) * .28);
      const tex = (x, y) => pxAt(rock, ((x % rock.w) + rock.w) % rock.w, ((y % band) + band) % band) || C('#0b0a0e');
      return { dur: 3.8, crop: () => ({ x: 0, y: 0, w: 1440, h: 900 }), frame(t) {
        show(t < 1.4 ? n : to);
        O.clear();
        for (let i = 0; i < cols; i++) {
          const fall = clamp((t - .2 - delay[i]) * 1100, 0, 460), leave = clamp((t - 2.2 - delay[i]) * 1100, 0, 460);
          const top = Math.floor(leave / 4) * 4, bot = Math.floor(fall / 4) * 4;
          for (let y = top; y < bot; y++) for (let x = i * cw; x < (i + 1) * cw && x < 720; x++) O.px(x, y, y >= bot - 2 && bot < 450 ? C('#0b0a0e') : tex(x, y - bot));
          if (bot > 0 && bot < 450) for (let k = 0; k < 3; k++) O.rect(i * cw + 2 + k * 4, bot + 4 + ((k * 5 + fr(t)) % 9), 2, 2, tex(i * cw + k * 4, k * 7));
          if (top > 0 && top < 450) for (let k = 0; k < 3; k++) O.rect(i * cw + 2 + k * 4, top - 8 - ((k * 3 + fr(t)) % 7), 2, 2, tex(i * cw + k, k * 5 + 3));
        }
        O.flush();
        place(title, 720, 450, true);
        wipe(title, t - 1.1, 1.2);
      } };
    } });

  /* ---------- the expedition wheel ---------- */
  const PARTIES = [
    ['grandarmy', 'The Grand Army Post', "Veterans of the town's Grand Army recently returned from the war.", ['runner', 'warlord', 'assassin']],
    ['dig', 'The Antiquarian Society’s Dig', 'Local antiquarians and hired navvies in search of what lies beneath the library.', ['runner', 'sapper', 'major']],
    ['burglars', 'The Burglars’ Crew', 'A crew of Boston cracksmen, hired to steal.', ['seer', 'captain', 'assassin']],
    ['order', 'The Order of the Quiet Tide', 'Members of the Cult seeking endless power.', ['runner', 'captain', 'sapper']],
    ['kennel', 'The Ratcatcher’s Kennel', 'The town’s ratcatcher and his dogs, bound for Wrenhaven’s last unsearched cellar.', ['runner', 'warlord', 'major']],
    ['asylum', 'The Alienist’s Asylum', 'An alienist, his attendants, and the patients who dreamt of the library.', ['runner', 'captain', 'martyr']],
    ['works', 'The Machinist’s Works', 'Machinists of the Tide Engine, sending their own creations into the depths.', ['captain', 'warlord', 'colonel']],
    ['watch', 'The Wrenhaven Watch', "Wrenhaven's night-watch, armed with their own traps.", ['mine', 'warlord', 'grate']],
  ];
  const portrait = (id, role) => S.url(`pp_${id}_${role}`) ? `pp_${id}_${role}` : `pp_${id}_warlord`;
  add('wheel', { group: 'Between fights', name: 'The expedition wheel', dur: 3.4,
    note: 'Turning the wheel three stops at once: each turn rolls the portraits round, the stops tick along, and the turns slow (a quick one, then longer) until it settles on the Order of the Quiet Tide with a small bounce.',
    async make(dv) {
      SCR.render(dv, 'enamel', 3, 'title');
      dv.insertAdjacentHTML('beforeend', `<div class="modal-back"></div><section class="panel fxwheel">
        <header class="ph"><h2 class="sec">Choose an expedition</h2><span class="lab">Eight expeditions</span></header>
        <div class="fxw-stage"><span class="fxw-mini l"></span><div class="fxw-figs"><div class="fxw-g a"></div><div class="fxw-g b"></div></div><span class="fxw-mini r"></span></div>
        <h3 class="disp fxw-name"></h3><p class="fxw-short"></p>
        <div class="fxw-stops">${PARTIES.map(() => '<i></i>').join('')}</div>
        <div class="row fxw-acts">${btn('Turn', 'Left', 's')}${btn('Begin the descent', 'Enter')}${btn('Turn', 'Right', 's')}</div></section>`);
      await settle(dv);
      const O = overlay(dv), W = dv.querySelector('.fxwheel'), ga = W.querySelector('.fxw-g.a'), gb = W.querySelector('.fxw-g.b'), name = W.querySelector('.fxw-name'), short = W.querySelector('.fxw-short');
      const stops = [...W.querySelectorAll('.fxw-stops i')], ml = W.querySelector('.fxw-mini.l'), mr = W.querySelector('.fxw-mini.r');
      const figs = i => PARTIES[i][3].map(r => `<span class="pfig"><i class="base"></i>${img(portrait(PARTIES[i][0], r))}</span>`).join('');
      const turns = [[.5, .14], [.64, .2], [.84, .3]].map(([at, d], k) => ({ at: at + k * .06, d }));
      let last = '';
      const fill = (g, i) => { if (g.dataset.i !== String(i)) { g.dataset.i = i; g.innerHTML = figs(i); } };
      const SW = W.querySelector('.fxw-stage').offsetWidth;
      return { dur: 3.4, crop: () => { const b = box(W, dv); return { x: b.x - 40, y: b.y - 40, w: b.w + 80, h: b.h + 80 }; }, frame(t) {
        O.clear();
        let at = 0, k = -1, p = 0;
        turns.forEach((tr, i) => { if (t >= tr.at + tr.d) at = i + 1; else if (t >= tr.at) { k = i; p = (t - tr.at) / tr.d; } });
        const cur = k >= 0 ? k : at, nx = cur + 1;
        fill(ga, cur); fill(gb, nx);
        const q = Math.floor(p * 6) / 6;
        ga.style.transform = `translateX(${k >= 0 ? -ev(q * SW) : 0}px)`; ga.style.opacity = k >= 0 ? 1 - q * .7 : 1;
        gb.style.display = k >= 0 ? '' : 'none'; gb.style.transform = `translateX(${ev((1 - q) * SW)}px)`;
        const settle = t - (turns[2].at + turns[2].d), bounce = settle >= 0 ? seq(settle, 0, [-6, -2, 2, 0], 1 / 16) : 0;
        if (k < 0) ga.style.transform = `translateX(${bounce}px)`;
        const show = k >= 0 && q >= .5 ? nx : cur;
        const txt = PARTIES[show][1];
        if (txt !== last) { last = txt; name.textContent = txt; short.textContent = PARTIES[show][2]; }
        stops.forEach((s, i) => s.classList.toggle('on', i === show));
        ml.innerHTML = img(portrait(PARTIES[(show + 7) % 8][0], 'warlord')); mr.innerHTML = img(portrait(PARTIES[(show + 1) % 8][0], 'warlord'));
        if (k >= 0 && fr(t - turns[k].at) === 0) { const s = box(stops[show], dv); star(O, (s.x + s.w / 2) / U, (s.y + s.h / 2) / U, 3, C('#e3b236'), C('#fff6e0')); }
        if (settle >= 0 && settle < 5 / FPS) { const b = L(box(name, dv)); for (let i = 0; i < 4; i++) star(O, b.x + [-6, b.w + 6, -10, b.w + 10][i], b.cy + [-4, -4, 4, 4][i], [1, 2, 3, 2, 1][fr(settle)], C('#e3b236'), C('#fff6e0')); }
        O.flush();
      } };
    } });

  /* ---------- a rite read, a pact sealed ---------- */
  function room(dv, title, sub, inner) {
    SCR.render(dv, 'enamel', 3, 'map');
    dv.insertAdjacentHTML('beforeend', `<div class="modal-back"></div><section class="panel fxroom"><header class="ph"><h2 class="sec">${title}</h2><span class="lab">${sub}</span></header>${inner}</section>`);
    return dv.querySelector('.fxroom');
  }
  // A rite's sigil, as strokes: the Late Hour is a clock face, its ticks, two hands near midnight, a broken ring.
  function lateHour(cx, cy) {
    const S = [], circ = (r, a0, a1, n = 40) => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + (a1 - a0) * i / n; return [cx + Math.cos(a) * r, cy + Math.sin(a) * r]; });
    S.push(circ(30, -Math.PI / 2, Math.PI * 1.5, 64));
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2 - Math.PI / 2, r0 = i % 3 ? 25 : 22; S.push([[cx + Math.cos(a) * r0, cy + Math.sin(a) * r0], [cx + Math.cos(a) * 28, cy + Math.sin(a) * 28]]); }
    S.push([[cx, cy], [cx + Math.cos(-Math.PI / 2 - .26) * 20, cy + Math.sin(-Math.PI / 2 - .26) * 20]]);
    S.push([[cx, cy], [cx + Math.cos(-Math.PI / 2 + .12) * 14, cy + Math.sin(-Math.PI / 2 + .12) * 14]]);
    S.push(circ(38, -Math.PI / 2 + .35, Math.PI * 1.5 - .35, 50));
    S.push([[cx - 3, cy], [cx, cy - 3], [cx + 3, cy], [cx, cy + 3], [cx - 3, cy]]);
    return S;
  }
  add('rite', { group: 'Between fights', name: 'A rite is read', dur: 3.8,
    note: 'In a Reading Room: reading the Late Hour draws its sigil stroke by stroke, the sigil flares once, and its price (3 sanity) leaves the HUD.',
    async make(dv) {
      const R = room(dv, 'A Reading Room', 'Read a rite for sanity', `<div class="fxroom-in"><div class="fxsigil"></div><article class="card k-relic r-rare fxrcard"><header class="ch"><span class="ck">Rite</span><span class="cr">Read: 3 sanity</span></header>
        <div class="cb"><h3 class="ct">The Late Hour</h3><p class="crules">The tide waits for two additional losses before revealing either book.</p></div><footer class="cf">${btn('Read', 'R')}</footer></article></div>`);
      await settle(dv);
      const hud = dv.querySelector('.hud'); if (getComputedStyle(hud).position === 'static') hud.style.position = 'relative'; hud.style.zIndex = 7;   // the price is paid in the open
      const O = overlay(dv), san = hudSan(dv), sb = L(box(R.querySelector('.fxsigil'), dv)), T = tube(dv);
      const strokes = lateHour(sb.cx, sb.cy), lens = strokes.map(s => s.slice(1).reduce((a, p, i) => a + Math.hypot(p[0] - s[i][0], p[1] - s[i][1]), 0)), total = lens.reduce((a, b) => a + b, 0);
      const rb = R.querySelector('.fxrcard .btn');
      return { dur: 3.8, crop: () => { const b = box(R, dv); return { x: 200, y: 0, w: b.x + b.w + 30 - 200, h: b.y + b.h + 30 }; }, frame(t) {
        O.clear();
        for (let i = 0; i < 3; i++) chips(O, T, 30 - i, t - 2.3 - i * .08);
        const p = clamp((t - .3) / 1.8, 0, 1) * total, flare = t >= 2.25 && t < 2.25 + 3 / FPS;
        let left = Math.floor(p * 8) / 8, head = null;
        const ink = flare ? '#f6e6f8' : '#c48ad4';
        for (let k = 0; k < strokes.length && left > 0; k++) {
          const s = strokes[k];
          for (let i = 1; i < s.length && left > 0; i++) {
            const [x0, y0] = s[i - 1], [x1, y1] = s[i], l = Math.hypot(x1 - x0, y1 - y0), f = Math.min(1, left / l);
            const xe = lerp(x0, x1, f), ye = lerp(y0, y1, f);
            O.line(x0 + 1, y0 + 1, xe + 1, ye + 1, C('#3a1a48')); O.line(x0, y0, xe, ye, C(ink));
            left -= l; head = [xe, ye];
          }
        }
        if (head && t < 2.15) { O.rect(head[0] - 1, head[1] - 1, 3, 3, C('#f6e6f8')); O.px(head[0] + 2, head[1] - 2, C('#c48ad4'), .6); }
        const fs = t - 2.25;
        if (fs >= 0 && fs < .5) ring(O, sb.cx, sb.cy, 40 + fs * 90, C('#c48ad4'), .8 - fs * 1.4, 1);
        san(t >= 2.3 ? 28 : 31);
        rb.classList.toggle('s', t >= 2.3); 
        rb.style.filter = t >= 2.25 && t < 2.25 + 2 / FPS ? 'brightness(1.6)' : '';
        O.flush();
      } };
    } });

  add('pact', { group: 'Between fights', name: 'A pact is sealed', dur: 3.2,
    note: 'Taking the Long Table (field one more piece; its upkeep is 3): a wax seal comes down on the pact’s plate with the pact’s sign pressed into it, the card jolts, the wax spreads and spatters, cools darker, and the pact reads Sealed.',
    async make(dv) {
      const R = room(dv, 'A pact', 'Bound for the descent', `<div class="fxroom-in one"><article class="card offer k-relic r-legendary fxpcard"><header class="ch"><span class="ck">Pact</span><span class="cr">Upkeep 3</span></header>
        <div class="oart fxpart">${img('i_pact_table')}</div><div class="cb"><h3 class="ct">The Long Table</h3><p class="crules">Field one more piece.</p></div><footer class="cf">${btn('Seal the pact', 'S')}</footer></article></div>`);
      const icon = await spritePx('i_pact_table'), r = rng(41); await settle(dv);
      const O = overlay(dv), card = R.querySelector('.fxpcard'), ob = L(box(card.querySelector('.oart'), dv)), bt = card.querySelector('.cf .btn');
      const cx = Math.round(ob.x + ob.w - 30), cy = Math.round(ob.cy + 2), RAD = 15;
      const lobes = Array.from({ length: 7 }, () => [r() * 6.28, 2 + r() * 3]), drops = Array.from({ length: 12 }, () => [r() * 6.28, 20 + r() * 12, r() < .4 ? 2 : 1]);
      // the sign: the icon's opaque box, sampled to 16 px, each pixel kept as its lightness
      let x0 = icon.w, y0 = icon.h, x1 = 0, y1 = 0;
      for (let j = 0; j < icon.h; j++) for (let i = 0; i < icon.w; i++) if (icon.d[(j * icon.w + i) * 4 + 3] > 128) { x0 = Math.min(x0, i); y0 = Math.min(y0, j); x1 = Math.max(x1, i); y1 = Math.max(y1, j); }
      const SG = 16, sign = [];
      for (let j = 0; j < SG; j++) for (let i = 0; i < SG; i++) {
        const sx = x0 + Math.floor(i * (x1 - x0 + 1) / SG), sy = y0 + Math.floor(j * (y1 - y0 + 1) / SG), k = (sy * icon.w + sx) * 4;
        sign.push(icon.d[k + 3] > 128 ? (icon.d[k] * .3 + icon.d[k + 1] * .55 + icon.d[k + 2] * .15) / 255 : -1);
      }
      const at = (i, j) => i < 0 || j < 0 || i >= SG || j >= SG ? -1 : sign[j * SG + i];
      const HOT = { hi: '#f6a07a', body: '#e0603c', lo: '#b8323a', dark: '#6a1a22' }, SET = { hi: '#d4705a', body: '#b8323a', lo: '#8a242c', dark: '#4e1218' };
      return { dur: 3.2, crop: () => { const b = box(R, dv); return { x: b.x - 30, y: b.y - 30, w: b.w + 60, h: b.h + 60 }; }, frame(t) {
        O.clear();
        const s = t - .8;
        if (s >= 0) {
          const k = fr(s), sc = [2.0, 1.7, 1.4, 1.18, 1.05, 1][Math.min(5, k)], dy = [-70, -46, -26, -12, -4, 0][Math.min(5, k)], land = k >= 5;
          const W = s > 1.1 ? SET : HOT, rad = RAD * sc, spread = land ? Math.min(1, (k - 5) / 4) : 0, ext = Math.ceil(rad + 8);
          // the wax: a disc lit from the top left, a pressed ring inside it, lobes squeezed out where it landed
          for (let y = -ext; y <= ext; y++) for (let x = -ext; x <= ext; x++) {
            const a = Math.atan2(y, x), d = Math.hypot(x, y);
            let lim = rad; if (land) for (const [la, lr] of lobes) lim = Math.max(lim, rad + spread * lr * Math.max(0, Math.cos(a - la)) ** 8);
            if (d > lim) continue;
            const diag = (x + y) / Math.max(1, d);
            let c = W.body;
            if (d > lim - 1.5) c = W.dark;
            else if (d > lim - 3.5) c = diag < -.3 ? W.hi : diag > .3 ? W.lo : W.body;
            else if (land && Math.abs(d - (RAD - 4)) < .8) c = diag < 0 ? W.lo : W.hi;   // the ring the seal's die pressed: shade where the light can't reach
            O.px(cx + x, cy + dy + y, C(c));
          }
          // the sign, pressed in: its light parts stand up in the wax, its dark parts sink; a shadow on the edges facing the light
          if (land) for (let j = 0; j < SG; j++) for (let i = 0; i < SG; i++) {
            const v = at(i, j); if (v < 0) continue;
            const ul = at(i - 1, j) < 0 || at(i, j - 1) < 0;
            O.px(cx - SG / 2 + i, cy - SG / 2 + j, C(ul ? W.dark : v > .55 ? W.hi : v > .3 ? W.body : W.lo));
          }
          if (land) for (const [a, d, sz] of drops) { const q = Math.min(1, (s - 5 / FPS) * 7); if (q > 0) O.rect(cx + Math.cos(a) * d * q, cy + Math.sin(a) * d * q * .8, sz, sz, C(W.lo)); }
          if (k === 5 || k === 6) for (let i = 0; i < 4; i++) star(O, cx + [-1, 1, -1, 1][i] * (rad + 4), cy + [-1, -1, 1, 1][i] * (rad + 2), k === 5 ? 3 : 2, C('#fff6e0'), C(HOT.hi));
        }
        if (!shake(card, t, .8 + 5 / FPS, 5, 2)) card.style.transform = '';
        const sealed = s >= 1.1;
        bt.classList.toggle('s', sealed); bt.querySelector('span').textContent = sealed ? 'Sealed' : 'Seal the pact'; bt.querySelector('kbd').style.display = sealed ? 'none' : '';
        O.flush();
      } };
    } });
})(typeof self !== 'undefined' ? self : this);
