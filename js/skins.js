/* None of Us May Wake: the skins (docs/SKINS.md). A skin repaints an expedition's figures, or the horrors', in another
 * matter: a war memorial's bronze, a terracotta army, a chapel window, a banknote's engraving. Each is earned in the
 * Register by a deed of its own (C.SKINS, C.ACCESSIONS 'skin:<id>').
 *
 * A skin is a painter over a figure's pixels: FD.LOOKS[id].paint({ w, h, px, outline }, frame, name) returns new pixels.
 * The sprite renderer asks for 'name~id' (js/sprites.js), so any figure of the art takes any skin, and a skin that
 * moves (LOOKS[id].moves) has a second frame even where its figure has none. Every figure of a side is painted alike
 * by the same rule, so a skin never tells one hidden piece from another; it never touches a rank badge.
 * Pure functions of the pixels and their place: the same figure always paints the same. */
(function (root) {
  'use strict';
  const FD = root.FD = root.FD || {};

  /* ---------- Colour ---------- */
  const hex = c => { const n = parseInt(c.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
  const rgb = (r, g, b) => '#' + [r, g, b].map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
  const lumOf = c => { const [r, g, b] = hex(c); return (0.299 * r + 0.587 * g + 0.114 * b) / 255; };
  const satOf = c => { const [r, g, b] = hex(c); const mx = Math.max(r, g, b), mn = Math.min(r, g, b); return mx ? (mx - mn) / mx : 0; };
  const hueOf = c => {
    const [r, g, b] = hex(c).map(v => v / 255), mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
    if (!d) return -1;
    const h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return (h * 60 + 360) % 360;
  };
  const mix = (a, b, t) => { const A = hex(a), B = hex(b); return rgb(A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t); };
  // A ramp of colours read at t (0 to 1), stepped (pixel art keeps its flat bands).
  const step = (ramp, t) => ramp[Math.max(0, Math.min(ramp.length - 1, Math.floor(t * ramp.length)))];
  // The figure's own light, stretched over the ramp: its darkest ink to its brightest highlight.
  function lightRange(img) {
    let lo = 1, hi = 0;
    for (const row of img.px) for (const c of row) if (c && c !== img.outline) { const l = lumOf(c); if (l < lo) lo = l; if (l > hi) hi = l; }
    return hi > lo ? l => (l - lo) / (hi - lo) : () => 0.5;
  }
  // A fixed noise of a place (and a salt), 0 to 1.
  const noise = (x, y, k) => { let n = (x * 374761393 + y * 668265263 + (k | 0) * 2147483647) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };

  /* ---------- The figure ---------- */
  const copy = img => ({ w: img.w, h: img.h, outline: img.outline, px: img.px.map(r => r.slice()) });
  const at = (img, x, y) => (y >= 0 && y < img.h && x >= 0 && x < img.w ? img.px[y][x] : null);
  const isOutline = (img, x, y) => { const c = at(img, x, y); return !!c && c === img.outline; };
  // Body: a filled pixel that is not the drawn outline.
  const body = (img, x, y) => { const c = at(img, x, y); return !!c && c !== img.outline; };
  const box = img => {
    let x0 = img.w, y0 = img.h, x1 = -1, y1 = -1;
    for (let y = 0; y < img.h; y++) for (let x = 0; x < img.w; x++) if (img.px[y][x]) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    return { x0, y0, x1, y1 };
  };
  // Paint each body pixel with f(colour, x, y, t) (t: its light in the figure's range); the outline with o.
  function paintBody(img, f, o) {
    const out = copy(img), t = lightRange(img);
    for (let y = 0; y < img.h; y++) for (let x = 0; x < img.w; x++) {
      const c = img.px[y][x];
      if (!c) continue;
      if (c === img.outline) { if (o !== undefined) out.px[y][x] = typeof o === 'function' ? o(x, y) : o; continue; }
      out.px[y][x] = f(c, x, y, t(lumOf(c)));
    }
    return out;
  }
  // The body's edge lit from the top left (a pixel whose upper or left neighbour is not body) and in shade bottom right.
  const litEdge = (img, x, y) => !body(img, x - 1, y) || !body(img, x, y - 1);
  const shadeEdge = (img, x, y) => !body(img, x + 1, y) || !body(img, x, y + 1);

  /* ---------- The skins ---------- */
  const LOOKS = {};
  const look = (id, paint, moves) => { LOOKS[id] = { id, paint, moves: !!moves }; };

  // The Bronze Memorial (the Grand Army): cast in bronze, polished where hands have touched it, green in the folds.
  look('bronze', img => paintBody(img, (c, x, y, t) => {
    const ramp = ['#1c1108', '#3a2412', '#5e3c1c', '#86582a', '#b07c3e', '#d8a85c', '#f4d692'];
    if (t < 0.2 && body(img, x - 1, y) && body(img, x + 1, y) && body(img, x, y - 1) && body(img, x, y + 1) && noise(x, y, 7) < 0.4) return noise(x, y, 8) < 0.5 ? '#2f5e4e' : '#4a8a74';
    const lift = litEdge(img, x, y) ? 0.2 : shadeEdge(img, x, y) ? -0.12 : 0;
    return step(ramp, t * 0.85 + 0.08 + lift);
  }, '#120a04'));

  // The Ghost Regiment (the Grand Army): the regiment that did not come back, pale blue and thin as breath; it shimmers.
  look('ghost', (img, frame) => {
    const ramp = ['#10243a', '#24486a', '#3f74a0', '#76aed2', '#bfe6fa', '#f0fcff'];
    const out = paintBody(img, (c, x, y, t) => {
      if (t < 0.4 && (x + y + frame) % 2 === 0 && !litEdge(img, x, y)) return null;   // seen through
      return step(ramp, t * 0.8 + 0.2 + (litEdge(img, x, y) ? 0.15 : 0));
    }, (x, y) => ((x + y + frame) % 3 === 0 ? '#e8faff' : '#8fd4f2'));
    return out;
  }, true);

  // The Terracotta Host (the Dig): fired clay, matte, cracked, a little paint left in the deepest lines.
  look('terracotta', img => paintBody(img, (c, x, y, t) => {
    const ramp = ['#2a1208', '#4e2412', '#7a3c1e', '#a2562c', '#c4743e', '#de9a60', '#f2c08a'];
    if (noise(x, y, 3) < 0.07 && t > 0.3) return '#4e2412';   // a crack
    if (t < 0.18 && noise(x, y, 4) < 0.3) return '#4a5a7a';   // the old paint
    return step(ramp, t * 0.75 + 0.18 + (litEdge(img, x, y) ? 0.1 : 0));
  }, '#1a0a04'));

  // Sealed in Amber (the Dig): the find itself, a dark shape inside a drop of amber, with a glint that travels.
  look('amber', (img, frame) => {
    const b = box(img), out = copy(img), t = lightRange(img);
    const cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2, rx = (b.x1 - b.x0) / 2 + 1.6, ry = (b.y1 - b.y0) / 2 + 1.2;
    const inDrop = (x, y) => ((x + 0.5 - cx - 0.5) / rx) ** 2 + ((y + 0.5 - cy - 0.5) / ry) ** 2 <= 1;
    const glint = frame ? 9 : 4;
    for (let y = 0; y < img.h; y++) for (let x = 0; x < img.w; x++) {
      if (!inDrop(x, y)) { out.px[y][x] = null; continue; }
      const edge = !inDrop(x - 1, y) || !inDrop(x + 1, y) || !inDrop(x, y - 1) || !inDrop(x, y + 1);
      const c = img.px[y][x];
      if (edge) { out.px[y][x] = '#5a2c04'; continue; }
      const k = ((x - b.x0) + (y - b.y0)) / (rx + ry) / 2;   // the drop lit from the top left
      let col = step(['#ffd878', '#f6b636', '#e8981c', '#c87410', '#a2560a'], k);
      if (c) col = c === img.outline ? '#3a1804' : step(['#2a1204', '#40200a', '#5a3010', '#7a4818'], t(lumOf(c)));
      if (Math.abs((x - b.x0) - (y - b.y0) - glint) < 1 && !(c && c !== img.outline)) col = '#fff4c8';
      out.px[y][x] = col;
    }
    return out;
  }, true);

  // The Shadow Play (the Burglars): a cut-paper silhouette, and the gold of a lamp catching its top edge.
  look('shadow', img => paintBody(img, (c, x, y, t) => {
    if (!body(img, x, y - 1) || (!body(img, x - 1, y) && noise(x, y, 1) < 0.6)) return t > 0.45 ? '#f6d27a' : '#c89a3a';
    return t > 0.8 ? '#221c2a' : '#0b0910';
  }, '#050407'));

  // The Engraver's Plate (the Burglars): every face a banknote's, cut in green ink, line by line.
  look('engraving', img => paintBody(img, (c, x, y, t) => {
    const ink = '#163a28', paper = '#ece4c4';
    if (t < 0.22) return ink;
    if (t < 0.45) return (x + y) % 2 === 0 ? ink : '#2e5a40';
    if (t < 0.7) return (x - y) % 3 === 0 ? ink : paper;
    if (t < 0.88) return (y % 3 === 0 && x % 2 === 0) ? '#5a7a5a' : paper;
    return '#fbf6e4';
  }, '#0c2418'));

  // The Drowned (the Order): green with the sea, barnacled, wet on top, and the water still running off it.
  look('drowned', (img, frame) => {
    const ramp = ['#061619', '#0c2b30', '#164a4c', '#246a64', '#3c907e', '#72bca2', '#b6e6d0'];
    const out = paintBody(img, (c, x, y, t) => {
      if (t > 0.25 && t < 0.7 && noise(x, y, 11) < 0.06) return noise(x, y, 12) < 0.5 ? '#d8d0b4' : '#8c866c';   // barnacles
      if (!body(img, x, y - 1)) return '#c4f2e6';   // wet
      return step(ramp, t * 0.8 + 0.1);
    }, '#04100f');
    // The water running off: below the figure's lowest edges, a drop that falls a pixel between frames.
    for (let x = 0; x < img.w; x++) for (let y = img.h - 2; y > 0; y--) {
      if (!img.px[y][x] || img.px[y + 1][x]) continue;
      if (noise(x, 0, 21) < 0.22 && y + 1 + frame < img.h && !out.px[y + 1 + frame][x]) out.px[y + 1 + frame][x] = '#3c907e';
      break;
    }
    return out;
  }, true);

  // The Chapel Window (the Order): stained glass, the figure cut into panes of jewel colours and leaded between them;
  // each pane keeps the figure's own light, so the shape still reads.
  look('glass', img => {
    const out = copy(img), t = lightRange(img);
    const JEWEL = [['#5a0818', '#a8142c', '#e8506a'], ['#7a4a06', '#d8961a', '#ffd860'], ['#083e24', '#16844a', '#5ad08a'], ['#0c1a62', '#2244b8', '#6a96f6'], ['#36104e', '#6e2aa8', '#b07aee'], ['#0a4a5a', '#1a8aa0', '#6ad4e6']];
    // A pane is a cell of a skewed grid, three pixels by four, its colour fixed by the cell.
    const cell = (x, y) => { const cy = Math.floor(y / 4), cx = Math.floor((x + (cy % 2) * 2) / 3); return cx * 97 + cy * 31; };
    for (let y = 0; y < img.h; y++) for (let x = 0; x < img.w; x++) {
      const c = img.px[y][x];
      if (!c) continue;
      if (c === img.outline || !body(img, x, y)) { out.px[y][x] = '#120e16'; continue; }
      const k = cell(x, y);
      const lead = [[1, 0], [0, 1]].some(([dx, dy]) => body(img, x + dx, y + dy) && cell(x + dx, y + dy) !== k);
      if (lead) { out.px[y][x] = '#241c2c'; continue; }
      const l = t(lumOf(c)), J = JEWEL[Math.floor(noise(k, 0, 5) * JEWEL.length)];
      out.px[y][x] = l > 0.9 ? '#fff6e0' : J[l < 0.3 ? 0 : l < 0.65 ? 1 : 2];
    }
    return out;
  });

  // The Plague Year (the Kennel): sickly yellow, swollen dark at the joints, and flies that never settle.
  look('plague', (img, frame) => {
    const ramp = ['#14140a', '#2e2e12', '#52501e', '#7c7830', '#a8a250', '#d0c886', '#ece6b6'];
    const out = paintBody(img, (c, x, y, t) => {
      if (t > 0.3 && t < 0.75 && noise(x, y, 31) < 0.05) return '#5a1a12';
      return step(ramp, t * 0.85 + 0.1);
    }, '#0a0a04');
    const b = box(img);
    const flies = frame ? [[-3, 1], [2, -2], [5, 0]] : [[-2, -1], [3, 0], [4, -3]];
    for (const [dx, dy] of flies) { const x = Math.round((b.x0 + b.x1) / 2) + dx, y = b.y0 + dy; if (y >= 0 && x >= 0 && x < img.w && !out.px[y][x]) out.px[y][x] = '#1a1a10'; }
    return out;
  }, true);

  // The Taxidermist's Case (the Kennel): stuffed and mounted, sepia, sewn up the middle with pale thread.
  look('stuffed', img => {
    const b = box(img), seam = Math.round((b.x0 + b.x1) / 2);
    return paintBody(img, (c, x, y, t) => {
      if (x === seam && y > b.y0 + 2 && y < b.y1 - 1) return y % 2 ? '#efe4cc' : '#3a2414';
      if ((x === seam - 1 || x === seam + 1) && y % 4 === 1 && y > b.y0 + 2 && y < b.y1 - 1) return '#efe4cc';
      return step(['#1c120a', '#3a2614', '#5e4024', '#866038', '#b08a58', '#d8ba88'], t * 0.85 + 0.1);
    }, '#100a06');
  });

  // The Inkblot (the Asylum): what do you see? Each figure folded on itself in black ink, a different fold each moment.
  look('inkblot', (img, frame) => {
    const b = box(img), cx = (b.x0 + b.x1) / 2, out = copy(img), t = lightRange(img);
    for (let y = 0; y < img.h; y++) for (let x = 0; x < img.w; x++) {
      const left = frame ? x >= cx : x <= cx;
      const sx = left ? x : Math.round(2 * cx - x);   // the side kept, mirrored onto the other
      const c = at(img, sx, y);
      if (!c) { out.px[y][x] = null; continue; }
      if (c === img.outline) { out.px[y][x] = '#d8d0bc'; continue; }   // the card it was pressed on
      const l = t(lumOf(c));
      out.px[y][x] = l < 0.5 ? (noise(x, y, 9) < 0.08 ? '#2a2236' : '#0a0810') : (l < 0.62 && noise(x, y, 10) < 0.5 ? '#0a0810' : '#ece6d6');
    }
    return out;
  }, true);

  // The Porcelain Ward (the Asylum): a glazed doll, white and blue, cracked across.
  look('porcelain', img => {
    const b = box(img), crack = new Set();
    // One crack: a walk down and across the figure, fixed by its size.
    let x = Math.round(b.x0 + (b.x1 - b.x0) * 0.3);
    for (let y = b.y0 + 3; y < b.y1 - 2; y++) { crack.add(x + ',' + y); x += noise(x, y, 17) < 0.5 ? 1 : 0; if (x > b.x1) break; }
    return paintBody(img, (c, x, y, t) => {
      if (crack.has(x + ',' + y) && body(img, x, y)) return '#4a5470';
      if (satOf(c) > 0.35 && t < 0.8) return t < 0.4 ? '#1a3488' : '#3a5cc8';   // the painted blue
      if (litEdge(img, x, y) && t > 0.4) return '#ffffff';
      return step(['#5a6884', '#9aa6c0', '#cdd4e4', '#eceff6', '#f8f9fc'], t * 0.8 + 0.2);
    }, '#262c44');
  });

  // The Blueprint (the Works): the machine as it was drawn, white line on blue, ruled.
  look('blueprint', img => paintBody(img, (c, x, y, t) => {
    const n = [[1, 0], [0, 1]].some(([dx, dy]) => { const d = at(img, x + dx, y + dy); return d && d !== img.outline && Math.abs(lumOf(d) - lumOf(c)) > 0.28; });
    if (!body(img, x - 1, y) || !body(img, x, y - 1) || !body(img, x + 1, y) || !body(img, x, y + 1) || n) return '#eaf2ff';
    if (x % 4 === 0 || y % 4 === 0) return '#2f62b0';
    return t > 0.7 ? '#245aa8' : '#1a4892';
  }, '#0e2c66'));

  // The Pour (the Works): fresh from the foundry, a black crust over metal still bright in every seam; it breathes.
  look('molten', (img, frame) => {
    const out = paintBody(img, (c, x, y, t) => {
      if (t < 0.38) return step(frame ? ['#ff4a0c', '#ff9a22', '#ffd860', '#fff4c0'] : ['#d8300a', '#ff7a1a', '#ffc040', '#ffe890'], 1 - t / 0.38);
      return step(['#3a1810', '#24100a', '#160a06'], (t - 0.38) / 0.62) === '#160a06' && litEdge(img, x, y) ? '#4a2416' : step(['#3a1810', '#24100a', '#160a06'], (t - 0.38) / 0.62);
    }, frame ? '#2a0c04' : '#1a0804');
    // Sparks over it.
    const b = box(img);
    for (const [dx, dy] of frame ? [[-4, -2], [3, -4]] : [[2, -1], [-3, -3]]) { const x = Math.round((b.x0 + b.x1) / 2) + dx, y = b.y0 + dy; if (y >= 0 && x >= 0 && x < img.w && !out.px[y][x]) out.px[y][x] = frame ? '#ffd860' : '#ff9a22'; }
    return out;
  }, true);

  // Gaslight (the Watch): lit by one lamp from the left, the rest of the figure lost in the dark.
  look('gaslight', img => {
    const b = box(img);
    return paintBody(img, (c, x, y, t) => {
      const lamp = 1 - (x - b.x0) / Math.max(1, b.x1 - b.x0);
      return step(['#08070a', '#1e140c', '#3e2a14', '#704a1e', '#ae7a30', '#e8b456', '#ffe6a6'], t * 0.55 + lamp * 0.45);
    }, '#060508');
  });

  // The Silver Print (the Watch): an old photograph of the Watch, grey, grained, scratched, flickering like a film.
  look('silver', (img, frame) => {
    const b = box(img), scratch = b.x0 + Math.floor(noise(b.x1, b.y1, 2) * (b.x1 - b.x0 + 1));
    return paintBody(img, (c, x, y, t) => {
      if (x === scratch && noise(x, y, 40 + frame) < 0.55) return '#f2eee6';
      const g = (noise(x, y, 50 + frame) - 0.5) * 0.18;
      return step(['#121110', '#2e2b28', '#504b46', '#78716a', '#a29a90', '#cac2b6', '#ece6da'], t * 0.9 + 0.05 + g);
    }, '#0a0908');
  }, true);

  // The Pale Congregation (the horrors): bone and ash, every one of them, as they were laid out.
  look('pale', img => paintBody(img, (c, x, y, t) => {
    if (t < 0.2) return '#120f0c';
    if (noise(x, y, 61) < 0.04 && t > 0.4) return '#6e665a';
    return step(['#3a342c', '#6a6254', '#9c927e', '#cac0aa', '#ece4d0', '#fbf7ec'], t * 0.85 + 0.12 + (litEdge(img, x, y) ? 0.1 : 0));
  }, '#0c0a08'));

  // The Ink Below (the horrors): living ink with a red sheen along its edges, dripping where it stands.
  look('ink', (img, frame) => {
    const out = paintBody(img, (c, x, y, t) => {
      if (litEdge(img, x, y)) return t > 0.5 ? '#e0507e' : '#9a2a56';
      return t > 0.75 ? '#3a1434' : t > 0.4 ? '#1c0a1e' : '#0a0410';
    }, '#4a0e2a');
    for (let x = 0; x < img.w; x++) for (let y = img.h - 2; y > 0; y--) {
      if (!img.px[y][x] || img.px[y + 1][x]) continue;
      if (noise(x, 1, 71) < 0.3 && y + 1 + frame < img.h && !out.px[y + 1 + frame][x]) out.px[y + 1 + frame][x] = '#1c0a1e';
      break;
    }
    return out;
  }, true);

  FD.LOOKS = LOOKS;
  if (typeof module !== 'undefined' && module.exports) module.exports = LOOKS;
})(typeof self !== 'undefined' ? self : this);
