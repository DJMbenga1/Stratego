'use strict';
/* Port pixel art from Wrenhaven (the Plate tileset, 32x32) into this game's sprite format.
 * Usage: node tools/port-wrenhaven.js [path-to-wrenhaven]   (default: ../wrenhaven)
 * Writes js/art-wrenhaven.js. Re-run it whenever the Wrenhaven art changes; don't edit the output by hand.
 */
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const wh = path.resolve((require.main === module && process.argv[2]) || process.env.WRENHAVEN || path.join(root, '..', 'wrenhaven'));
const src = fs.readFileSync(path.join(wh, 'build/src/js/tiles_plate.js'), 'utf8');

function grab(name) {
  const i = src.indexOf('const ' + name + '=');
  if (i < 0) throw new Error('Not found in tiles_plate.js: ' + name);
  const s = src.indexOf('{', i);
  let depth = 0, j = s;
  for (; j < src.length; j++) {
    if (src[j] === '{') depth++;
    else if (src[j] === '}' && --depth === 0) break;
  }
  return JSON.parse(src.slice(s, j + 1));
}
const PAL = grab('PLATE_PAL215');
const T = grab('PLATE_T215');

// Accent inks the Plate takes from the game rather than its palette (Wrenhaven's own hex values).
const ACCENT = { eyeHunt: '#e8604c', gilt: '#ead17e', blood: '#a9473b', lamp: '#f2b85c', lampCore: '#fff1c4' };
const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const mix = (a, b, t) => '#' + hex(a).map((v, i) => Math.round(v + (hex(b)[i] - v) * t).toString(16).padStart(2, '0')).join('');
function tones(name) {
  if (PAL[name]) return PAL[name];
  const b = ACCENT[name] || '#ff00ff';
  return [mix(b, '#000000', 0.62), mix(b, '#000000', 0.32), b, mix(b, '#ffffff', 0.35)];
}

function decode(key, remap) {
  const t = T[key];
  if (!t) throw new Error('No Wrenhaven tile ' + key);
  const out = [];
  const re = /([.a-zA-Z])(\d*)/g;
  let m;
  while ((m = re.exec(t.d))) {
    const n = m[2] ? +m[2] : 1;
    const idx = m[1] === '.' ? -1 : (m[1] >= 'a' ? m[1].charCodeAt(0) - 97 : m[1].charCodeAt(0) - 65 + 26);
    for (let k = 0; k < n; k++) out.push(idx);
  }
  if (out.length !== 1024) throw new Error(`${key}: ${out.length} pixels, expected 1024`);
  return out.map(i => {
    if (i < 0) return null;
    const [mat, shade] = t.l[i].split(':');
    let name = mat === 'A' ? t.a : mat === 'B' ? t.b : mat;
    if (remap && remap[name]) name = remap[name];
    return tones(name)[+shade];
  });
}

const CHARS = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#$%&*+-=?@^_~';
function toSprite(keys, opts) {
  // keys: one tile, or several layered bottom to top.
  const px = new Array(1024).fill(null);
  // A layer is a tile name, or [name, { material: newMaterial }] to recolour it (the man's coat and trousers).
  for (const k0 of [].concat(keys)) { const [k, remap] = Array.isArray(k0) ? k0 : [k0, null]; decode(k, remap).forEach((c, i) => { if (c) px[i] = c; }); }
  const pal = {}, back = {};
  const rows = [];
  for (let y = 0; y < 32; y++) {
    let row = '';
    for (let x = 0; x < 32; x++) {
      const c = px[y * 32 + x];
      if (!c) { row += '.'; continue; }
      if (!back[c]) { const ch = CHARS[Object.keys(pal).length]; if (!ch) throw new Error('Too many colours'); pal[ch] = c; back[c] = ch; }
      row += back[c];
    }
    rows.push(row);
  }
  const def = { w: 32, h: 32, pal, rows };
  if (opts && opts.outline) def.outline = opts.outline;
  return def;
}

// Horrors get a faint rim so their dark edges read against the board, as the Plate's lamp catches an edge.
const RIM = { outline: '#2c2638' };
const MAP = {
  // The horrors, by rank
  e_warlord: ['fig.cyclops', RIM],
  e_captain: ['fig.curator', RIM],
  e_colonel: ['fig.hive', RIM],
  e_major: ['fig.sitter', RIM],
  e_sapper: ['fig.hound', { outline: '#3e3a58' }],
  e_runner: ['fig.moth', RIM],
  e_seer: ['fig.listener', RIM],
  e_assassin: ['fig.whisperer', { outline: '#3e3a58' }],
  e_martyr: ['fig.drowned', RIM],
  e_mine: ['fig.mimic', RIM],
  e_banner: ['item.ledger81', RIM],
  // The expedition's dog
  p_runner: ['fig.terrier329', null],
  // The Eye in the Wall
  x_eye: ['fig.watcher', null],
  x_eye_shut: ['fig.watcher.shut', null],
  x_eye_flesh: ['wall.flesh.eye', null],
  // Relic icons from Wrenhaven's items
  r_mirror: ['item.mirror', null],
  r_chalk: ['item.chalk', null],
  // The floors' masters
  b_curator: ['fig.curator', RIM],
  b_restorer: ['fig.restorer', RIM],
  b_vigil: ['fig.vigil', RIM],
  b_mourner: ['fig.mourner', RIM],
  b_climber: ['fig.climber', RIM],
  b_sleeper: ['feat.god', RIM],
  // The second master of each floor.
  b_watchman: ['fig.watchman', RIM],
  b_lodger: ['fig.lodger', RIM],
  b_follower: ['fig.follower', RIM],
  b_unpicker: ['fig.unpicker', RIM],
  b_mothmother: ['fig.mothmother', RIM],
  b_mare: ['fig.mare', RIM],
};
// Each floor: floor tiles, and the tiles for squares nothing can enter.
const FLOORS = {
  1: { floor: ['floor.boards.1', 'floor.boards.2', 'floor.boards.3', 'floor.boards.4'], block: ['wall.shelf.1', 'wall.shelf.2', 'wall.shelf.3'] },
  2: { floor: ['floor.bind.1', 'floor.bind.2', 'floor.bind.3'], block: ['wall.bind.1', 'wall.bind.2', 'wall.bind.3'] },
  3: { floor: ['floor.wet.1', 'floor.wet.2', 'floor.wet.3'], block: ['water.1', 'water.2', 'water.3'] },
  4: { floor: ['floor.salt.1', 'floor.salt.2', 'floor.salt.3'], block: ['wall.cata.1', 'wall.cata.2', 'wall.cata.3'] },
  5: { floor: ['floor.iron.1', 'floor.iron.2'], block: ['wall.iron.1', 'wall.iron.2'] },
  6: { floor: ['floor.flesh.1', 'floor.flesh.2', 'floor.flesh.3'], block: ['wall.flesh.1', 'wall.flesh.2'] },
};

// The expeditions: each party's pieces, built from Wrenhaven's man (body, arms, hats, garments, held things)
// and its figures. Sprite names are pp_<party>_<type>; the book is everyone's Lullaby.
const B = (coat, legs) => ['man.body', { cloth: coat, tan: legs }];
const ARMS = ['man.arm.l', 'man.arm.r.down'], ARMS_OUT = ['man.arm.l', 'man.arm.r.out'];
const PARTIES = {
  grandarmy: {
    warlord: [B('navy', 'grey'), ...ARMS, 'man.own.belt', 'man.own.holster', 'man.wear.capelet', 'man.hat.veteran'],
    captain: [B('navy', 'grey'), ...ARMS_OUT, 'man.own.belt', 'man.hat.veteran', 'man.held.blade'],
    sapper: [B('navy', 'leather'), ...ARMS_OUT, 'man.wear.gaiters', 'man.wear.goggles', 'man.hat.veteran', 'man.held.blunt'],
    runner: [B('navy', 'grey'), ...ARMS_OUT, 'man.own.kerchief', 'man.hat.veteran', 'man.held.stick'],
    seer: [B('navy', 'grey'), ...ARMS, 'man.wear.comforter', 'man.hat.veteran', 'man.lamp.hand'],
    assassin: [B('green', 'grey'), ...ARMS_OUT, 'man.wear.glengarry', 'man.held.gun'],
    martyr: [B('navy', 'grey'), ...ARMS_OUT, 'man.wear.collar', 'man.hat.veteran', 'man.held.pole'],
    mine: ['item.powder272'],
  },
  dig: {
    warlord: [B('wine', 'leather'), ...ARMS_OUT, 'man.wear.comforter', 'man.held.blunt'],
    captain: [B('black', 'grey'), ...ARMS_OUT, 'man.wear.waistcoat', 'man.wear.bowler', 'man.held.stick'],
    sapper: [B('tan', 'leather'), ...ARMS, 'man.hat.antiquarian', 'man.own.book'],
    runner: ['fig.terrier329'],
    seer: [B('tan', 'leather'), ...ARMS_OUT, 'man.wear.gaiters', 'man.wear.deerstalker', 'man.held.pole'],
    assassin: [B('cloth', 'grey'), ...ARMS, 'man.wear.cravat', 'man.wear.pincenez', 'man.wear.stovepipe'],
    martyr: [B('leather', 'leather'), ...ARMS_OUT, 'man.wear.smokeglass', 'man.wear.souwester', 'man.lamp.belt'],
    mine: ['over.sidehole'],
  },
  burglars: {
    warlord: [B('red', 'black'), ...ARMS_OUT, 'man.wear.rib'],
    captain: [B('lead', 'black'), ...ARMS_OUT, 'man.glove.l', 'man.glove.r.out', 'man.wear.bowler', 'man.held.knife'],
    sapper: [B('wine', 'black'), ...ARMS, 'man.wear.waistcoat', 'man.wear.smokeglass', 'man.wear.stovepipe'],
    runner: ['fig.shutboy109'],
    seer: [B('lead', 'black'), ...ARMS, 'man.wear.sealcap', 'man.lamp.hand'],
    assassin: [B('lead', 'black'), ...ARMS_OUT, 'man.glove.l', 'man.glove.r.out', 'man.own.kerchief', 'man.hat.burglar', 'man.held.blunt'],
    martyr: [B('tan', 'grey'), ...ARMS, 'man.wear.collar', 'man.wear.bowler'],
    mine: ['feat.bell'],
  },
  order: {
    warlord: [B('robe', 'robe'), 'man.own.robe', ...ARMS, 'man.wear.tiara277'],
    captain: [B('robe', 'robe'), 'man.own.robe', ...ARMS_OUT, 'man.hat.cultist', 'man.held.knife'],
    sapper: [B('robe', 'robe'), 'man.own.robe', ...ARMS, 'man.wear.capelet', 'man.own.chain', 'man.own.book'],
    runner: ['fig.whelp'],
    seer: ['fig.dreamer'],
    assassin: ['fig.prompter'],
    martyr: ['fig.choir'],
    mine: ['feat.sigil.2'],
  },
  kennel: {
    warlord: ['fig.phound'],
    captain: [B('green', 'leather'), ...ARMS, 'man.hat.ratcatcher', 'man.lamp.belt', 'man.held.stick'],
    sapper: [B('tan', 'leather'), ...ARMS_OUT, 'man.wear.gaiters', 'man.wear.souwester', 'man.held.pole'],
    runner: ['fig.terrier329'],
    seer: ['enc.rat272'],
    assassin: ['fig.wilf'],
    martyr: ['fig.terrier329.jack'],
    mine: ['feat.trap88'],
  },
  asylum: {
    warlord: [B('linen', 'grey'), ...ARMS_OUT, 'man.wear.collar', 'man.held.blunt'],
    captain: [B('cloth', 'grey'), ...ARMS, 'man.hat.alienist', 'man.own.chain', 'man.wear.pincenez'],
    sapper: [B('black', 'grey'), ...ARMS, 'man.wear.waistcoat', 'man.wear.pincenez', 'man.held.stick'],
    runner: [B('linen', 'pale'), 'man.own.barefeet', ...ARMS_OUT],
    seer: ['fig.b281child'],
    assassin: [B('linen', 'pale'), 'man.own.barefeet', ...ARMS_OUT, 'man.hat.crazed'],
    martyr: ['fig.clementine'],
    mine: ['door.shut'],
  },
  works: {
    warlord: ['sig.walkengine'],
    captain: [B('leather', 'cloth'), 'man.arm.l', 'man.brass.arm.r.out', 'man.hat.machinist', 'man.wear.goggles', 'man.held.blunt'],
    sapper: [B('navy', 'leather'), ...ARMS_OUT, 'man.wear.eyeshade', 'man.held.blunt'],
    runner: [B('navy', 'black'), ...ARMS_OUT, 'man.own.kerchief', 'man.wear.glengarry'],
    seer: ['fig.gardener286'],
    assassin: [B('leather', 'black'), ...ARMS_OUT, 'man.wear.comforter', 'man.wear.goggles', 'man.held.blunt'],
    martyr: [B('black', 'black'), ...ARMS, 'man.wear.smokeglass', 'man.wear.sealcap'],
    mine: ['furn.boiler'],
  },
};

// Loaded as a module (tools/sprite-preview.js), it only lends its tile reader and compositions.
if (require.main !== module) { module.exports = { T, toSprite, decode, MAP, PARTIES, RIM }; return; }

const out = {};
for (const [name, [key, opts]] of Object.entries(MAP)) out[name] = toSprite(key, opts);
for (const [party, set] of Object.entries(PARTIES)) for (const [type, layers] of Object.entries(set)) out[`pp_${party}_${type}`] = toSprite(layers, { outline: '#2c2638' });
const counts = {};
for (const [f, set] of Object.entries(FLOORS)) {
  set.floor.forEach((k, i) => { out[`t_f${f}_floor_${i}`] = toSprite(k); });
  set.block.forEach((k, i) => { out[`t_f${f}_block_${i}`] = toSprite(k); });
  counts[f] = { floor: set.floor.length, block: set.block.length };
}

let js = `/* None of Us May Wake: pixel art ported from Wrenhaven (the Plate tileset, 32x32), by the same author.
 * Generated by tools/port-wrenhaven.js from Wrenhaven's build/src/js/tiles_plate.js. Do not edit by hand.
 * The horrors, the Eye in the Wall, the floors' masters, the terrier, and each floor's tiles. */
(function (root) {
  const FD = root.FD = root.FD || {};
  const D = FD.SpriteData = FD.SpriteData || {};
  FD.FloorTiles = ${JSON.stringify(counts)};
  Object.assign(D, {
`;
for (const [name, def] of Object.entries(out)) {
  js += `    ${JSON.stringify(name)}: { w: 32, h: 32,${def.outline ? ` outline: '${def.outline}',` : ''} pal: ${JSON.stringify(def.pal)},\n      rows: [\n${def.rows.map(r => `        '${r}'`).join(',\n')}] },\n`;
}
js += '  });\n})(typeof self !== \'undefined\' ? self : this);\n';
fs.writeFileSync(path.join(root, 'js/art-wrenhaven.js'), js);
console.log(`Wrote js/art-wrenhaven.js: ${Object.keys(out).length} sprites, ${Math.round(js.length / 1024)} KB`);
