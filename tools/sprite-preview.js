'use strict';
/* Contact sheets for choosing and checking piece art, from Wrenhaven's tiles (needs a checkout: ../wrenhaven,
 * or WRENHAVEN=path) and this game's own sprites. Writes a PNG.
 *
 *   node tools/sprite-preview.js --tiles 'fig.*' --out figs.png            every tile whose name matches
 *   node tools/sprite-preview.js --spec spec.json --out sheet.png [--silhouette] [--scale 2]
 *   node tools/sprite-preview.js --party grandarmy --out ga.png            a party's current pieces
 *
 * spec.json: { "rows": [ { "label": "grandarmy", "items": [ item, ... ] }, ... ] } where an item is
 *   { "name": "warlord", "layers": ["man.body", ...], "outline": "#2c2638" }  a composition, as in PARTIES
 *   { "name": "x", "tile": "fig.hound" }                                       one Wrenhaven tile
 *   { "name": "x", "sprite": "e_warlord" }                                     a sprite already in the game
 * Layers recolour as in tools/port-wrenhaven.js: ["man.body", { "cloth": "navy", "tan": "grey" }].
 * --silhouette adds a second copy of every row drawn as solid black shapes: if two pieces have the
 * same silhouette, a player cannot tell them apart at a glance. Each cell also shows the art at 1x.
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const port = require('./port-wrenhaven.js');

const args = {};
for (let i = 2; i < process.argv.length; i++) {
  const a = process.argv[i];
  if (a.startsWith('--')) { const k = a.slice(2); const v = process.argv[i + 1]; if (!v || v.startsWith('--')) args[k] = true; else { args[k] = v; i++; } }
}
const scale = +args.scale || 2;
const out = path.resolve(args.out || 'sheet.png');

// The game's own sprites (js/art-*.js), for comparison with what is there now.
function gameSprites() {
  const ctx = { self: {} };
  ctx.self.self = ctx.self;
  const dir = path.join(__dirname, '..', 'js');
  for (const f of fs.readdirSync(dir).filter(f => /^art-.*\.js$/.test(f))) vm.runInNewContext(fs.readFileSync(path.join(dir, f), 'utf8'), { self: ctx.self });
  return (ctx.self.FD && ctx.self.FD.SpriteData) || {};
}
let GAME = null;
function pixels(item) {
  let def;
  if (item.sprite) { GAME = GAME || gameSprites(); def = GAME[item.sprite]; if (!def) throw new Error('No game sprite ' + item.sprite); }
  else def = port.toSprite(item.tile ? [item.tile] : item.layers, { outline: item.outline });
  const w = def.w || def.rows[0].length, h = def.h || def.rows.length;
  const px = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const ch = (def.rows[y] || '')[x];
    px.push(!ch || ch === '.' || ch === ' ' ? null : def.pal[ch] || '#ff00ff');
  }
  return { w, h, px, outline: def.outline || item.outline || null };
}

let rows = [];
if (args.tiles) {
  const re = new RegExp('^' + String(args.tiles).replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*') + '$');
  const names = Object.keys(port.T).filter(n => re.test(n));
  for (let i = 0; i < names.length; i += 12) rows.push({ label: '', items: names.slice(i, i + 12).map(n => ({ name: n, tile: n })) });
} else if (args.party) {
  const set = port.PARTIES[args.party];
  if (!set) throw new Error('No party ' + args.party);
  rows.push({ label: args.party, items: Object.entries(set).map(([t, layers]) => ({ name: t, layers, outline: '#2c2638' })) });
} else if (args.spec) {
  rows = JSON.parse(fs.readFileSync(args.spec, 'utf8')).rows;
} else { console.error('Give --tiles, --party or --spec'); process.exit(1); }

const data = rows.map(r => ({ label: r.label || '', items: r.items.map(it => { try { return Object.assign({ name: it.name }, pixels(it)); } catch (e) { return { name: it.name + ' (' + e.message + ')', w: 32, h: 32, px: [] }; } }) }));
const html = `<!doctype html><meta charset="utf-8"><body style="margin:0;background:#1a1622;color:#e8dfc6;font:12px monospace">
<div id="root" style="display:inline-block;padding:10px"></div><script>
const data = ${JSON.stringify(data)}, scale = ${scale}, sil = ${!!args.silhouette};
const root = document.getElementById('root');
function cell(it, black) {
  const d = document.createElement('div'); d.style.cssText = 'display:inline-block;vertical-align:top;margin:4px;width:' + (it.w * scale + it.w + 12) + 'px;text-align:center';
  const c = document.createElement('canvas'); c.width = it.w * scale; c.height = it.h * scale; c.style.cssText = 'background:#3a3346;image-rendering:pixelated';
  const g = c.getContext('2d');
  const at = (x, y) => it.px[y * it.w + x];
  for (let y = 0; y < it.h; y++) for (let x = 0; x < it.w; x++) {
    let col = at(x, y);
    if (!col && it.outline && !black && [[1,0],[-1,0],[0,1],[0,-1]].some(([dx, dy]) => x + dx >= 0 && x + dx < it.w && y + dy >= 0 && y + dy < it.h && at(x + dx, y + dy))) col = it.outline;
    if (!col) continue;
    g.fillStyle = black ? '#000' : col; g.fillRect(x * scale, y * scale, scale, scale);
  }
  const small = document.createElement('canvas'); small.width = it.w; small.height = it.h; small.style.cssText = 'background:#3a3346;margin-left:4px;vertical-align:bottom';
  small.getContext('2d').drawImage(c, 0, 0, it.w, it.h);
  const l = document.createElement('div'); l.textContent = it.name; l.style.cssText = 'word-break:break-all;margin-top:2px';
  d.append(c, small, l); return d;
}
for (const r of data) for (const black of sil ? [false, true] : [false]) {
  const row = document.createElement('div'); row.style.cssText = 'white-space:nowrap;margin-bottom:6px';
  const h = document.createElement('div'); h.textContent = r.label + (black ? ' (silhouettes)' : ''); h.style.cssText = 'color:#f2a93b;margin:2px 4px';
  row.append(h); for (const it of r.items) row.append(cell(it, black)); root.append(row);
}
</script>`;

(async () => {
  const { chromium } = require('playwright');
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 800, height: 600 } });
  await p.setContent(html);
  const el = await p.$('#root');
  await el.screenshot({ path: out });
  await b.close();
  console.log('Wrote ' + out);
})();
