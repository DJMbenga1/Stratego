/* UI directions prototype: the four directions' interface art. Each direction is one material for every
 * frame, button, card, tag and token, so the whole interface reads as one kit; the floors (floors.js) bring
 * their own map, board and backdrop inside it. Assets become CSS custom properties on .dv[data-dir]. */
(function (root) {
  'use strict';
  const { frame, bevel, bi, bw, tex, texCss, img, ellipse, put, rect, hash, outline, stamp } = root.PX;
  const m = (o, d, mm, l, h) => ({ o, d, m: mm, l, h });

  // A raised plate (buttons, plaques): outline, lit top/left, a thick dark bottom (it stands up), a fill.
  function plate(M, fill, opts = {}) {
    const th = opts.thick || 2;
    return frame({ t: 2, r: 2, b: 1 + th, l: 2, e: 8,
      sides: { top: [M.o, M.h], left: [M.o, M.l], right: [M.o, M.d], bottom: [M.o, ...Array(th - 1).fill(M.o === '#07060b' ? M.d : M.d), M.d].slice(0, 1 + th) },
      fill: fill || M.m, corner: opts.corner });
  }
  // Cut the four corner pixels of a frame (a chamfer of n).
  const chamfer = (n, col) => (g, W, H) => {
    for (let i = 0; i < n; i++) for (let j = 0; j < n - i; j++) {
      for (const [x, y] of [[i, j], [W - 1 - i, j], [i, H - 1 - j], [W - 1 - i, H - 1 - j]]) col ? put(g, x, y, col) : (g.px[y * g.w + x] = null);
    }
  };
  // A small pedestal for a piece: an ellipse lit from the top left, with a rim.
  function pedestal(M) {
    return img(28, 10, g => {
      ellipse(g, 14, 5.5, 13, 4.2, (x, y, d, dx, dy) => dy < -0.35 ? (dx < 0.2 ? M.h : M.l) : d > 0.72 ? M.d : M.m);
      ellipse(g, 14, 3.6, 10, 2.2, (x, y, d, dx) => dx < -0.3 ? M.h : M.l);
      outline(g, M.o);
    });
  }
  function ring(col, dark, w = 28) {
    return img(w, 10, g => {
      ellipse(g, w / 2, 5, w / 2 - 1, 4.2, (x, y, d) => d > 0.55 ? col : null);
      ellipse(g, w / 2, 5.6, w / 2 - 1, 4.2, (x, y, d) => (d > 0.55 && d <= 1) ? null : null);
      outline(g, dark);
    });
  }
  // Corner brackets only (a selection, or a frameless panel).
  function brackets(col, dark, n = 6, t = 2) {
    return frame({ t: n, r: n, b: n, l: n, e: 4, sides: { top: Array(n).fill(null), bottom: Array(n).fill(null), left: Array(n).fill(null), right: Array(n).fill(null) },
      corner: (g, W, H) => {
        for (const [fx, fy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
          for (let i = 0; i < n - 1; i++) for (let k = 0; k < t; k++) {   // arms stop short so their outline stays in the corner tile
            const X = a => fx ? W - 1 - a : a, Y = b => fy ? H - 1 - b : b;
            put(g, X(i), Y(k), col); put(g, X(k), Y(i), col);
          }
        }
        outline(g, dark);
      } });
  }

  const DIRS = {};

  /* ---------- A. Archive, Bound: oak, brass and bone, every frame one weight ---------- */
  DIRS.archive = () => {
    const oak = m('#08060a', '#1f1410', '#33211a', '#4a3124', '#664632');
    const brass = m('#140c06', '#5c3f16', '#946b2a', '#c89c48', '#f0d98c');
    const iron = m('#07060b', '#1c1826', '#2c2739', '#433b52', '#655b75');
    const violet = m('#0d0610', '#3e1c4a', '#6b2f78', '#a04fae', '#e0a0e8');
    const bone = m('#2a1f17', '#9c8a64', '#d9cda8', '#e6dcbc', '#f6efd9');
    const slate = m('#07060b', '#16141d', '#24212e', '#353042', '#4b4559');
    const brassCorner = (g, W, H) => {
      const rows = ['bbbbb', 'bbbb.', 'bb...', 'bb...', 'b....'];
      const pal = { b: brass.l };
      for (const [fx, fy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
        for (let y = 0; y < 5; y++) for (let x = 0; x < 5; x++) if (rows[y][x] === 'b') {
          const X = fx ? W - 1 - x : x, Y = fy ? H - 1 - y : y;
          put(g, X, Y, (x === 0 || y === 0) ? (fx || fy ? brass.l : brass.h) : brass.m);
        }
      }
    };
    const fr = frame({ t: 6, r: 6, b: 6, l: 6, e: 8,
      sides: { top: [oak.o, oak.h, oak.l, oak.m, oak.d, '#07060b'], left: [oak.o, oak.l, oak.m, oak.m, oak.d, '#07060b'],
        bottom: [oak.o, oak.d, oak.d, oak.m, oak.m, '#2a2433'], right: [oak.o, oak.d, oak.m, oak.m, oak.m, '#2a2433'] }, corner: brassCorner });
    const inset = frame({ t: 2, r: 2, b: 2, l: 2, e: 8, sides: { top: ['#07060b', '#0b0910'], left: ['#07060b', '#0b0910'], bottom: ['#2a2433', '#1d1828'], right: ['#2a2433', '#1d1828'] } });
    const card = frame({ t: 3, r: 3, b: 4, l: 3, e: 8, sides: { top: [bone.o, bone.h, bone.l], left: [bone.o, bone.h, bone.l], bottom: [bone.o, '#6b5a3e', bone.d, bone.m], right: [bone.o, bone.d, bone.m] }, fill: bone.l, corner: chamfer(1) });
    const tag = (M, f) => frame({ t: 1, r: 1, b: 1, l: 1, e: 4, sides: { top: [M], left: [M], right: [M], bottom: [M] }, fill: f });
    return {
      vars: {
        '--bg': '#0d0b12', '--ink': '#ece3c8', '--ink2': '#c2b597', '--ink3': '#857b6c', '--pink': '#2a2033', '--pink2': '#5a4a3a',
        '--yours': '#f0d98c', '--theirs': '#e0a0e8', '--bad': '#ef7b72', '--good': '#8fc26a', '--hi': '#ffd27a',
        '--f-disp': "'Jacquard 24'", '--f-body': "'Jersey 10'", '--f-lab': "'Jersey 10'",
        '--disp-col': '#f0d98c', '--sec-col': '#f0d98c', '--rule': '#946b2a',
      },
      frames: {
        frame: fr, inset, card,
        btn: plate(brass, brass.l), 'btn-s': plate(iron, iron.m), 'btn-p': plate(violet, violet.m),
        tab: plate(oak, oak.m), 'tab-on': plate(brass, brass.l),
        tag: tag('#4b4559', '#24212e'), 'tag-you': tag(brass.m, '#3a2a12'), 'tag-foe': tag(violet.m, '#2a1232'), 'tag-bad': tag('#8f1f27', '#3a0d12'),
        key: frame({ t: 1, r: 1, b: 2, l: 1, e: 4, sides: { top: [bone.h], left: [bone.h], right: [bone.d], bottom: [bone.d, '#6b5a3e'] }, fill: bone.m }),
        'plq-you': plate(brass, brass.l, { corner: chamfer(2) }), 'plq-foe': plate(violet, violet.m, { corner: chamfer(2) }),
        'rk-you': frame({ t: 1, r: 1, b: 2, l: 1, e: 4, sides: { top: [brass.h], left: [brass.h], right: [brass.d], bottom: [brass.d, brass.o] }, fill: brass.l }),
        'rk-foe': frame({ t: 1, r: 1, b: 2, l: 1, e: 4, sides: { top: [violet.h], left: [violet.h], right: [violet.d], bottom: [violet.d, violet.o] }, fill: violet.l }),
        tube: frame({ t: 2, r: 2, b: 2, l: 2, e: 4, sides: { top: ['#07060b', '#0b0910'], left: ['#07060b', '#0b0910'], bottom: ['#07060b', '#2a2433'], right: ['#07060b', '#2a2433'] }, fill: '#0d0a12' }),
        sel: brackets('#ffd27a', '#2a1404'), chip: frame({ t: 1, r: 1, b: 1, l: 1, e: 4, sides: { top: ['#07060b'], left: ['#07060b'], right: ['#2a2433'], bottom: ['#2a2433'] }, fill: '#120f18' }),
        mount: frame({ t: 4, r: 4, b: 4, l: 4, e: 8, sides: { top: [oak.o, oak.h, oak.l, '#07060b'], left: [oak.o, oak.l, oak.m, '#07060b'], bottom: [oak.o, oak.d, oak.m, '#2a2433'], right: [oak.o, oak.d, oak.m, '#2a2433'] }, corner: brassCorner }),
      },
      tex: {
        panel: tex(8, 8, (x, y) => ((x + y) % 4 === 0) ? '#17131f' : (hash(x, y, 3) < .08 ? '#1b1624' : '#14111b')),
        card: tex(16, 16, (x, y) => hash(x, y, 9) < .07 ? '#ddd1ae' : hash(x, y, 4) < .05 ? '#eee6cc' : '#e6dcbc'),
        hud: tex(16, 8, (x, y) => (y % 4 === 0 && hash(x, y, 2) < .6) ? '#2a1b15' : (hash(x >> 2, y, 5) < .5 ? '#33211a' : '#2e1e17')),
      },
      imgs: { 'base-you': pedestal(brass), 'base-foe': pedestal(violet), 'base-hid': pedestal(slate) },
    };
  };

  /* ---------- B. The Expedition Ledger: one notebook, ink on paper; the board is a mounted plate ---------- */
  DIRS.ledger = () => {
    const ink = '#2b2230', sepia = '#6b4b2e', page = '#e9dfc4', pageD = '#d3c5a0', red = '#b0383f', violet = '#5e2b6e', gam = '#c99a2e';
    const rough = (c, seed) => (a, d) => hash(a, d, seed) < .14 ? null : c;   // a stamped edge, not ruled
    const stampBtn = (c) => frame({ t: 2, r: 2, b: 2, l: 2, e: 12, sides: { top: [rough(c, 1), c], left: [rough(c, 2), c], right: [rough(c, 3), c], bottom: [rough(c, 4), c] }, fill: (x, y) => hash(x, y, 7) < .05 ? '#4a3d52' : c });
    const box = (c, f, seed = 5) => frame({ t: 2, r: 2, b: 2, l: 2, e: 12, sides: { top: [rough(c, seed), c], left: [rough(c, seed + 1), c], right: [rough(c, seed + 2), c], bottom: [rough(c, seed + 3), c] }, fill: f });
    const flourish = (g, W, H) => {
      const rows = ['xxxx.', 'x....', 'x.x..', 'x....', '.....'];
      for (const [fx, fy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) for (let y = 0; y < 5; y++) for (let x = 0; x < 5; x++)
        if (rows[y][x] === 'x') put(g, fx ? W - 1 - x : x, fy ? H - 1 - y : y, ink);
    };
    const pageFr = frame({ t: 5, r: 6, b: 7, l: 5, e: 8, sides: {
      top: [sepia, null, null, null, null], left: [sepia, null, null, null, null],
      right: [ink, '#a8977a', sepia, null, null, null], bottom: [ink, '#a8977a', sepia, '#c8b890', null, null, null] }, corner: flourish });
    return {
      vars: {
        '--bg': '#1a120d', '--ink': ink, '--ink2': '#4e4250', '--ink3': '#7a6a58', '--pink': ink, '--pink2': '#5b4c42',
        '--yours': '#8a5a10', '--theirs': violet, '--bad': red, '--good': '#2f6b3c', '--hi': '#b0383f',
        '--f-disp': "'Jacquarda Bastarda 9'", '--f-body': "'Jersey 10'", '--f-lab': "'Jersey 10'",
        '--disp-col': ink, '--sec-col': red, '--rule': red, '--page': page,
      },
      frames: {
        frame: pageFr, inset: box('#8e7d62', null, 11), card: frame({ t: 2, r: 3, b: 4, l: 2, e: 8, sides: { top: [sepia, '#fbf7ea'], left: [sepia, '#fbf7ea'], right: [ink, '#bfae88', '#efe8d4'], bottom: [ink, '#9e8c68', '#bfae88', '#efe8d4'] }, fill: '#f4efe0' }),
        btn: stampBtn(ink), 'btn-s': box(ink, page, 21), 'btn-p': stampBtn(violet),
        tab: frame({ t: 2, r: 2, b: 0, l: 2, e: 8, sides: { top: [sepia, '#f0e8d2'], left: [sepia, '#f0e8d2'], right: [sepia, '#c8b890'], bottom: [] }, fill: '#e2d5b2', corner: chamfer(2) }),
        'tab-on': frame({ t: 2, r: 2, b: 0, l: 2, e: 8, sides: { top: [ink, '#f2cf73'], left: [ink, '#f2cf73'], right: [ink, '#a57a1e'], bottom: [] }, fill: '#dcae45', corner: chamfer(2) }),
        tag: box('#8e7d62', null, 31), 'tag-you': box('#8a5a10', '#ecd9a0', 33), 'tag-foe': box(violet, '#e2cfe0', 35), 'tag-bad': box(red, '#f0d2cc', 37),
        key: box(sepia, '#f7f1e0', 41),
        'plq-you': stampBtn('#8a5a10'), 'plq-foe': stampBtn(violet),
        'rk-you': frame({ t: 1, r: 1, b: 2, l: 1, e: 4, sides: { top: [ink], left: [ink], right: [ink], bottom: [ink, '#5b4c42'] }, fill: '#f4efe0' }),
        'rk-foe': frame({ t: 1, r: 1, b: 2, l: 1, e: 4, sides: { top: [violet], left: [violet], right: [violet], bottom: [violet, '#2a1232'] }, fill: '#eadcec' }),
        tube: box(ink, '#f4efe0', 51),
        sel: brackets(red, '#4a1218'), chip: box('#a8977a', '#efe7d1', 61),
        mount: frame({ t: 7, r: 7, b: 8, l: 7, e: 8, sides: {
          top: ['#a8977a', '#f2ebd8', '#efe8d4', '#efe8d4', '#efe8d4', '#9e8c68', '#3a3040'], left: ['#a8977a', '#f2ebd8', '#efe8d4', '#efe8d4', '#efe8d4', '#9e8c68', '#3a3040'],
          right: ['#6b5a3e', '#bfae88', '#efe8d4', '#efe8d4', '#efe8d4', '#efe8d4', '#d8cbab'], bottom: ['#5a4a32', '#8e7d62', '#bfae88', '#efe8d4', '#efe8d4', '#efe8d4', '#efe8d4', '#d8cbab'] },
          fill: null, corner: (g, W, H) => {   // photo corners: black paper triangles
            for (const [fx, fy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) for (let y = 0; y < 10; y++) for (let x = 0; x < 10 - y; x++) {
              const X = fx ? W - 1 - x : x, Y = fy ? H - 1 - y : y;
              put(g, X, Y, (x + y === 9 - 0) ? '#4a3f4c' : (x === 0 || y === 0) ? '#1a1418' : '#2a2128');
            }
          } }),
      },
      tex: {
        panel: tex(8, 12, (x, y) => y === 11 ? '#c5cfd6' : hash(x, y, 3) < .05 ? '#e2d7b9' : page),
        card: tex(8, 12, (x, y) => y === 11 ? '#d3dde3' : hash(x, y, 9) < .04 ? '#ebe4d0' : '#f4efe0'),
        hud: tex(8, 8, (x, y) => hash(x, y, 3) < .05 ? '#e2d7b9' : page),
      },
      imgs: { 'base-you': pedestal(m('#1a1008', '#7a5414', '#b07f24', '#d8a83e', '#f4d68a')), 'base-foe': pedestal(m('#0d0610', '#3e1c4a', '#6b2f78', '#a04fae', '#e0a0e8')), 'base-hid': pedestal(m('#07060b', '#16141d', '#24212e', '#353042', '#4b4559')) },
    };
  };

  /* ---------- C. Lantern & Shadow: almost no chrome; the floor fills the screen, panels are dithered dark ---------- */
  DIRS.lantern = () => {
    const brassL = '#d8b35e', brassD = '#6b4a1f';
    const dither = (a, b) => (x, y) => ((x + y) % 2 === 0) ? a : b;
    const thin = (c, f) => frame({ t: 1, r: 1, b: 1, l: 1, e: 4, sides: { top: [c], left: [c], right: [c], bottom: [c] }, fill: f });
    const notch = (c, f, dk) => frame({ t: 2, r: 2, b: 3, l: 2, e: 8, sides: { top: [c, f], left: [c, f], right: [c, f], bottom: [dk, c, f] }, fill: f, corner: chamfer(2) });
    return {
      vars: {
        '--bg': '#050407', '--ink': '#efe6cc', '--ink2': '#c9bc9c', '--ink3': '#8f8574', '--pink': '#2a2033', '--pink2': '#5a4a3a',
        '--yours': '#e8c46a', '--theirs': '#d79be0', '--bad': '#f08a80', '--good': '#9fd07a', '--hi': '#ffd27a',
        '--f-disp': "'Jacquard 24'", '--f-body': "'Jersey 15'", '--f-lab': "'Jersey 10'",
        '--disp-col': '#f3e4b8', '--sec-col': '#e8c46a', '--rule': '#6b4a1f',
      },
      frames: {
        frame: brackets(brassL, '#050407', 7, 2), inset: frame({ t: 1, r: 1, b: 1, l: 1, e: 4, sides: { top: ['rgba(216,179,94,.28)'], left: ['rgba(216,179,94,.28)'], right: ['rgba(216,179,94,.28)'], bottom: ['rgba(216,179,94,.28)'] } }),
        card: frame({ t: 1, r: 1, b: 1, l: 1, e: 8, sides: { top: ['#f8f1dc'], left: ['#f8f1dc'], right: ['#b9a67c'], bottom: ['#b9a67c'] }, fill: '#e9dfc2' }),
        btn: notch('#3a2408', brassL, '#3a2408'), 'btn-s': notch(brassD, '#0e0c12', '#020203'), 'btn-p': notch('#a04fae', '#2a1232', '#020203'),
        tab: notch('#3a3346', '#0e0c12', '#020203'), 'tab-on': notch(brassL, '#2a1d0c', '#020203'),
        tag: thin('#5a5064', '#18151d'), 'tag-you': thin(brassD, '#21180b'), 'tag-foe': thin('#7a3a88', '#20102a'), 'tag-bad': thin('#9a2a30', '#2a0c10'),
        key: thin('#8f8574', '#18151d'),
        'plq-you': notch('#3a2408', brassL, '#3a2408'), 'plq-foe': notch('#2a0f33', '#a04fae', '#2a0f33'),
        'rk-you': thin('#3a2408', brassL), 'rk-foe': thin('#2a0f33', '#b866c4'),
        tube: thin('#6b4a1f', '#0b090e'),
        sel: brackets('#ffd27a', '#2a1404'), chip: thin('rgba(216,179,94,.22)', 'rgba(5,4,7,.55)'),
        mount: brackets(brassL, '#050407', 9, 2),
      },
      tex: {
        panel: tex(2, 2, dither('rgba(5,4,7,.92)', 'rgba(5,4,7,.78)')),
        card: tex(16, 16, (x, y) => hash(x, y, 9) < .05 ? '#ddd1ae' : '#e9dfc2'),
        hud: tex(2, 2, dither('rgba(5,4,7,.9)', 'rgba(5,4,7,.7)')),
      },
      imgs: { 'base-you': pedestal(m('#140c06', '#5c3f16', '#946b2a', '#c89c48', '#f0d98c')), 'base-foe': pedestal(m('#0d0610', '#3e1c4a', '#6b2f78', '#a04fae', '#e0a0e8')), 'base-hid': pedestal(m('#07060b', '#16141d', '#24212e', '#353042', '#4b4559')) },
    };
  };

  /* ---------- D. Enamel & Signal: flat enamel plates, a cream pinstripe, one ornament (the screws) ---------- */
  DIRS.enamel = () => {
    const black = '#1f1e25', iron = '#0b0a0e', cream = '#ece3c8', yellow = '#e3b236', violet = '#6e3483', red = '#b8323a';
    const plateE = (fill, stripe, opts = {}) => frame({ t: 4, r: 4, b: 5, l: 4, e: 8,
      sides: { top: [iron, fill, fill, stripe], left: [iron, fill, fill, stripe], right: [iron, fill, fill, stripe], bottom: [iron, iron, fill, fill, stripe] },
      fill, corner: (g, W, H) => {
        chamfer(1)(g, W, H);
        if (opts.chip) { put(g, W - 2, H - 3, '#3a3844'); put(g, W - 3, H - 3, '#3a3844'); put(g, W - 2, H - 4, '#3a3844'); }
      } });
    const big = (fill, stripe) => frame({ t: 6, r: 6, b: 7, l: 6, e: 8,
      sides: { top: [iron, fill, fill, fill, stripe, fill], left: [iron, fill, fill, fill, stripe, fill], right: [iron, fill, fill, fill, stripe, fill], bottom: [iron, iron, fill, fill, fill, stripe, fill] },
      fill: null, corner: (g, W, H) => {
        chamfer(1)(g, W, H);
        for (const [x, y] of [[2, 2], [W - 4, 2], [2, H - 5], [W - 4, H - 5]]) { put(g, x, y, '#cfc6ad'); put(g, x + 1, y, '#8e8775'); put(g, x, y + 1, '#8e8775'); put(g, x + 1, y + 1, '#4a4652'); }
        put(g, W - 2, H - 3, '#3a3844'); put(g, W - 3, H - 3, '#3a3844'); put(g, W - 2, H - 4, '#3a3844');
      } });
    const flat = f => frame({ t: 1, r: 1, b: 1, l: 1, e: 4, sides: { top: [f], left: [f], right: [f], bottom: [f] }, fill: f });
    // A card is a dark enamel plate, lit along its top and left, with a pinstripe in its rarity's colour.
    const plateC = '#24232b', lit = '#383641', shade = '#16151b';
    const cardE = stripe => frame({ t: 5, r: 5, b: 6, l: 5, e: 8,
      sides: { top: [iron, lit, plateC, stripe, plateC], left: [iron, lit, plateC, stripe, plateC],
        right: [iron, shade, plateC, stripe, plateC], bottom: [iron, iron, shade, plateC, stripe, plateC] }, fill: null, corner: chamfer(1) });
    // A legendary: a gilt edge where the others are lit, and a signal-vermilion pinstripe.
    const cardL = frame({ t: 5, r: 5, b: 6, l: 5, e: 8,
      sides: { top: [iron, '#e8c66a', plateC, '#e0603c', plateC], left: [iron, '#e8c66a', plateC, '#e0603c', plateC],
        right: [iron, '#9a6a24', plateC, '#e0603c', plateC], bottom: [iron, iron, '#9a6a24', plateC, '#e0603c', plateC] }, fill: null, corner: chamfer(1) });
    // The art window: a recess, and a pool of lamplight on its floor (dithered, no gradient).
    const artBg = img(144, 64, g => {
      for (let y = 0; y < 64; y++) for (let x = 0; x < 144; x++) put(g, x, y, y > 46 ? '#131217' : '#17161c');
      ellipse(g, 72, 52, 52, 11, (x, y, d) => d < .62 ? '#25242c' : d < .86 ? ((x + y) % 2 ? '#25242c' : '#1d1c23') : ((x + y) % 2 ? null : '#1d1c23'));
      for (let x = 0; x < 144; x++) if (x % 2) put(g, x, 46, '#1d1c23');
    });
    return {
      vars: {
        '--bg': '#101015', '--ink': cream, '--ink2': '#bdb49c', '--ink3': '#8a8372', '--pink': cream, '--pink2': '#8a8372',
        '--yours': yellow, '--theirs': '#c48ad4', '--bad': '#e0585e', '--good': '#7cc07a', '--hi': yellow,
        '--f-disp': "'Silkscreen'", '--f-body': "'Pixelify Sans'", '--f-lab': "'Pixelify Sans'",
        '--disp-col': cream, '--sec-col': yellow, '--rule': yellow,
      },
      frames: {
        frame: big(black, cream), inset: frame({ t: 1, r: 1, b: 1, l: 1, e: 4, sides: { top: ['#0b0a0e'], left: ['#0b0a0e'], right: ['#34323d'], bottom: ['#34323d'] }, fill: '#17161b' }),
        card: cardE('#8e8775'), 'card-u': cardE('#6fa8b8'), 'card-r': cardE('#c89c48'), 'card-l': cardL,
        art: frame({ t: 2, r: 2, b: 2, l: 2, e: 4, sides: { top: [iron, '#0f0e13'], left: [iron, '#0f0e13'], right: ['#3a3844', shade], bottom: ['#3a3844', shade] } }),
        btn: plateE(yellow, '#1f1e25'), 'btn-s': plateE(black, cream), 'btn-p': plateE(violet, cream),
        tab: plateE('#2c2b33', '#5a5664'), 'tab-on': plateE(yellow, '#1f1e25'),
        tag: flat('#3a3844'), 'tag-you': flat('#7a5c14'), 'tag-foe': flat('#4e2560'), 'tag-bad': flat('#7a1f25'),
        key: flat(cream),
        'plq-you': plateE(yellow, '#1f1e25'), 'plq-foe': plateE(violet, cream),
        'rk-you': flat(yellow), 'rk-foe': flat('#a465b8'),
        tube: frame({ t: 1, r: 1, b: 1, l: 1, e: 4, sides: { top: [iron], left: [iron], right: [iron], bottom: [iron] }, fill: '#2c2b33' }),
        sel: brackets(yellow, '#3a2a06', 6, 2), chip: flat('#2a2930'),
        mount: big(black, cream),
      },
      tex: {
        panel: tex(4, 4, () => black), card: tex(4, 4, () => plateC),
        hud: tex(4, 4, () => black),
      },
      imgs: { 'base-you': ring(yellow, '#3a2a06'), 'base-foe': ring('#a465b8', '#2a1232'), 'base-hid': ring('#6a6676', '#16151a'), 'art-bg': artBg },
    };
  };

  DIRS.archive.meta = { name: 'Archive, Bound', tag: 'A', material: 'Oak, brass and bone',
    pitch: 'Today’s Lamplit Archive with the clutter taken out: one oak frame weight, one brass button, one bone card, violet kept for the horrors alone. The safest change.' };
  DIRS.ledger.meta = { name: 'The Expedition Ledger', tag: 'B', material: 'Ink on paper',
    pitch: 'The interface is the expedition’s notebook, light and legible: ruled pages, index cards, ink stamps for buttons. Each floor’s board is a photograph mounted in it, and its map a plate pasted in.' };
  DIRS.lantern.meta = { name: 'Lantern & Shadow', tag: 'C', material: 'Darkness and a brass edge',
    pitch: 'Almost no chrome. The floor fills the whole screen; the interface is dithered shadow held by brass corners, and only the cards and the board are lit. The floors carry the look.' };
  DIRS.enamel.meta = { name: 'Enamel & Signal', tag: 'D', material: 'Enamel plates',
    pitch: 'The chosen direction (owner, 8 Dec 2026). Flat, graphic and fast to read, like the enamel signs of a mill or a railway: black plates with a cream pinstripe, signal yellow for yours, violet for theirs, square sign lettering. Cards are dark plates too; their pinstripe tells the rarity.' };

  // Build each direction once and return its CSS block.
  function css(id) {
    const d = DIRS[id]();
    const sel = `.dv[data-dir="${id}"]`;
    const out = [];
    for (const [k, v] of Object.entries(d.vars)) out.push(`${k}:${v}`);
    for (const [k, f] of Object.entries(d.frames)) { out.push(`--a-${k}:${bi(f)}`); out.push(`--a-${k}-bw:${bw(f)}`); }
    for (const [k, t] of Object.entries(d.tex)) out.push(`--t-${k}:${texCss(t)}`);
    for (const [k, t] of Object.entries(d.imgs)) out.push(`--i-${k}:url(${t.url})`);
    return `${sel}{${out.join(';')}}`;
  }
  root.UIDIR = { DIRS, css, ids: ['archive', 'ledger', 'lantern', 'enamel'] };
})(typeof self !== 'undefined' ? self : this);
