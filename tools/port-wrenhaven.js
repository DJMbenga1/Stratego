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
  // opts.zoom: a small object (a phial on the floor) is cut to its own box and drawn whole pixels larger (up to
  // zoom times, as large as the tile holds), centred, so an icon reads at a button's size.
  if (opts && opts.zoom) {
    let x0 = 32, y0 = 32, x1 = -1, y1 = -1;
    for (let i = 0; i < 1024; i++) if (px[i]) { const x = i % 32, y = (i / 32) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    const w = x1 - x0 + 1, h = y1 - y0 + 1, f = Math.max(1, Math.min(opts.zoom, Math.floor(32 / w), Math.floor(32 / h)));
    const ox = Math.floor((32 - w * f) / 2), oy = Math.floor((32 - h * f) / 2), src = px.slice();
    px.fill(null);
    for (let y = 0; y < h * f; y++) for (let x = 0; x < w * f; x++) px[(oy + y) * 32 + ox + x] = src[(y0 + ((y / f) | 0)) * 32 + x0 + ((x / f) | 0)];
  }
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
  // Roguelike pass 2: the intelligence relics
  r_transmission: ['odd.telephone', null],   // Final Transmission
  r_tripwire: ['item.snare', null],          // Tripwire
  r_orders: ['item.sealed81', null],         // Captured Orders
  // Roguelike pass 2: the tools
  r_rod: ['item.lamppole83', null],          // Prodding Rod: a long hooked pole
  r_shoes: ['item.slippers', null],          // Soft Shoes
  r_pincer: ['item.firetongs165', null],     // Pincer: the tongs
  // Roguelike pass 2: tempo
  r_march: ['item.brogans', null],           // Forced March: a marching boot
  r_conscript: ['item.crierbell83', null],   // Conscription: the bell that calls men up
  r_vengeance: ['item.sabre103', null],      // Vengeance: the fallen officer's sabre
  // Roguelike pass 5: deception
  r_colors: ['item.banner', { zoom: 2 }],    // False Colors: a furled flag, the colours a ship need not be sailing under
  r_counter: ['item.card129', { zoom: 2 }],  // Counterintelligence: a card turned face down
  r_pit: ['way.boards', null],               // Covered Pit: boards laid over a hole in the floor
  r_elastic: ['item.spring', { zoom: 2 }],   // Elastic Defense: a coiled spring, the line that gives and comes back
  r_shell: ['item.ef194_thimble', { zoom: 3 }], // Shell Game: the thimble of the thimblerig, the old shell game
  // Roguelike pass 6: intelligence and the reveal power-ups
  r_survey: ['item.p_map', { zoom: 2 }],        // Deep Reconnaissance: a surveyed plan of the rows
  r_report: ['feat.signote', { zoom: 2 }],      // Scout Report: a written report pinned up
  r_dispatch: ['furn.enginetelegraph', null],   // Last Dispatch: the telegraph that sends the runner's last word
  r_eye: ['item.stoneeye', { zoom: 3 }],        // Turned Eye: an eye of stone, turned the other way
  // Roguelike pass 6, the fortification stage
  r_kit: ['item.kind.tool', { zoom: 2 }],       // Engineer's Kit: a tool bag
  r_salt: ['feat.circle', null],                // Salt Circle: a ring poured on the floor
  r_wards: ['item.wardstone', { zoom: 2 }],     // Walking Wards: a ward-stone, carried
  x_barricade: ['furn.stackedboards', null],    // A barricade raised by Engineer's Kit: planks piled across the square
  // The stacking pass: the two doublers (docs/STACKING.md 5.3)
  r_twinglass: ['odd.stereoscope', null],       // The Twin Glass: a stereoscope, two glasses giving back one sight twice
  r_press: ['odd.copypress271', null],          // The Copying Press: a letter-copying press, its screw wound down
  // Roguelike pass 4: the reward choices
  i_teach: ['furn.dr.slate', null],          // Teach, Study, the tutor: a school slate
  i_retrain: ['furn.coatpegs', null],        // Retrain: two coats on their pegs
  i_stair: ['stairs.down', null],            // The stair after a master
  i_provisions: ['furn.jarshelf', null],     // The trader's Provisions shelf: a shelf of jars
  i_find: ['item.spade', null],              // The Dig's find: a spade
  // Variety pass: masters that wake
  i_wake: ['item.alarm272', null],           // A master's Awake line, its counter and its banner: an alarm clock
  i_asleep: ['odd.snuffer', null],           // A master's Asleep line: a candle snuffer, the light put out
  // Variety pass: Nerve
  i_steel: ['item.salts', { zoom: 3 }],      // Steel (E): a phial of salts, to steady the nerve before an attack (cut and drawn larger)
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
    warlord: [["fig.obsglass", {"black": "navy", "pallid": "skin", "eyeHunt": "skin", "verd": "navy"}]],
    captain: ["furn.eaglelectern"],
    colonel: [["enc.bellman276", {"wine": "navy", "brass": "soot", "cloth": "bluegl", "linen": "red", "verd": "gold", "wood": "wood", "gold": "brass"}]],
    major: [["enc.er_addr", {"coal": "navy", "cloth": "bluegl", "pale": "wood", "linen": "chalk", "leather": "black"}]],
    sapper: [["man.body", {"cloth": "navy", "tan": "grey"}], "man.arm.l", "man.arm.r.down", "man.hat.veteran", "furn.stokersshovel"],
    runner: [["fig.rival", {"tan": "navy"}]],
    seer: [["enc.photo", {"grey": "navy", "iron": "navy"}]],
    assassin: [["fig.reader", {"robe": "green", "mauve": "green", "pallid": "iron", "eye": "skin"}], ["man.hat.veteran", {"navy": "green"}]],
    martyr: [["fig.saleman", {"pale": "red", "iron": "wine", "tan": "black", "cloth": "bluegl", "linen": "bluegl", "rope": "red", "lamp": "black", "lampCore": "black"}], ["item.pike103", {"pale": "wood", "brass": "wood", "steel": "iron"}]],
    mine: ["feat.petard83"],
  },
  dig: {
    warlord: [["man.body", {"cloth": "leather", "tan": "black"}], "man.arm.l", "man.arm.r.down", "man.hat.machinist", ["man.wear.cape", {"cloth": "leather"}]],
    captain: [["man.body", {"cloth": "black", "tan": "grey"}], "man.arm.l", "man.arm.r.out", "man.wear.stovepipe", "man.held.pole"],
    colonel: [["man.body", {"cloth": "wine", "tan": "grey"}], "man.arm.l", "man.arm.r.out", "man.wear.bowler", "man.held.stick"],
    major: [["man.body", {"cloth": "navy", "tan": "leather"}], "man.arm.l", "man.arm.r.out", "man.wear.sealcap", "man.lamp.hand"],
    sapper: [["man.body", {"cloth": "tan", "tan": "leather"}], "man.arm.l", "man.arm.r.down", "man.hat.antiquarian", "item.spade"],
    runner: ["fig.terrier329"],
    seer: ["enc.daw271"],
    assassin: ["enc.rat276"],
    martyr: ["odd.exploder274"],
    mine: ["feat.sd_hollow"],
  },
  burglars: {
    warlord: [["enc.ragman", {"green": "lead"}]],
    captain: [["fig.cataloguer", {"pallid": "skin", "coal": "navy", "wood": "iron", "bone": "steel"}]],
    colonel: [["man.body", {"cloth": "skin", "paper": "skin", "brass": "skin", "tan": "black"}], ["man.wear.cape", {"cloth": "skin", "paper": "skin"}], ["man.wear.skirts.long", {"cloth": "red"}], ["man.arm.l", {"cloth": "skin"}], ["man.arm.r.down", {"cloth": "skin"}], ["man.own.belt", {"leather": "gold", "brass": "gilt"}]],
    major: [["man.body", {"cloth": "verd", "tan": "black"}], ["man.arm.l", {"cloth": "verd"}], ["man.arm.r.out", {"cloth": "verd"}], "man.hat.burglar", "item.pocketwatch"],
    sapper: [["man.body", {"cloth": "rust", "tan": "black"}], "man.arm.l", "man.arm.r.down", "man.hat.machinist", ["sig.jemmy", {"gilt": "iron"}]],
    runner: [["fig.shutboy109", {"bone": "hair", "linen": "green"}], "man.lamp.hand"],
    seer: ["enc.mutech"],
    assassin: [["enc.cat275", {"black": "lead"}]],
    martyr: [["man.body", {"cloth": "grey", "tan": "black"}], ["man.bind.torso", {"linen": "rope"}], ["man.bind.legs", {"linen": "rope"}], "man.bind.head"],
    mine: ["feat.bell"],
  },
  order: {
    warlord: [["super.tentacle", {"flesh": "mauve", "pallid": "chalk", "board": "robe"}]],
    captain: [["man.body", {"cloth": "mauve", "tan": "robe"}], ["man.own.robe", {"robe": "mauve"}], ["man.arm.l", {"cloth": "mauve"}], ["man.arm.r.out", {"cloth": "mauve"}], ["man.held.pole", {"steel": "chalk", "wood": "robe"}], "man.hat.cultist"],
    colonel: [["man.body", {"cloth": "mauve", "tan": "robe"}], ["man.own.robe", {"robe": "mauve"}], ["man.arm.l", {"cloth": "mauve"}], ["man.arm.r.out", {"cloth": "mauve"}], ["man.lamp.hand", {"lamp": "robe", "lampCore": "chalk"}]],
    major: [["fig.prompter", {"black": "mauve", "gilt": "chalk", "pallid": "chalk"}]],
    sapper: [["fig.gleaner", {"bone": "mauve", "hair": "robe", "blood": "robe", "soot": "robe"}]],
    runner: [["fig.whelp", {"coal": "chalk", "eyeHunt": "mauve"}]],
    seer: [["enc.parrot273", {"grey": "mauve", "silver": "chalk", "red": "chalk", "eye": "chalk", "wood": "robe", "stone": "robe"}]],
    assassin: [["enc.snatch274", {"black": "robe", "tan": "mauve", "bone": "chalk", "pallid": "chalk", "cloth": "mauve"}]],
    martyr: [["fig.dreamchild", {"linen": "mauve", "hair": "chalk"}]],
    mine: [["feat.sign", {"lamp": "chalk"}]],
  },
  kennel: {
    warlord: [["fig.phound", {"lampCore": "leather"}]],
    captain: [["man.body", {"cloth": "green", "tan": "leather"}], "man.arm.l", "man.arm.r.down", "man.hat.ratcatcher", ["item.lamppole83", {"brass": "wood", "gilt": "rope"}]],
    colonel: [["fig.npc", {"tan": "amber"}], ["man.lamp.hand", {"iron": "leather", "lamp": "iron", "lampCore": "iron"}]],
    major: [["man.body", {"cloth": "hair", "tan": "tan"}], ["man.arm.l", {"cloth": "hair"}], ["man.arm.r.out", {"cloth": "hair"}], "man.wear.deerstalker", "man.held.gun"],
    sapper: [["enc.er_name", {"tan": "navy", "pale": "navy", "lead": "navy", "rope": "leather", "cloth": "leather"}], ["item.snare", {"iron": "steel"}]],
    runner: ["enc.terrier274"],
    seer: ["item.songbird"],
    assassin: [["enc.beewife", {"coal": "wine", "grey": "robe", "gilt": "slime"}]],
    martyr: ["odd.kennel"],
    mine: ["feat.trap88"],
  },
  asylum: {
    warlord: [["enc.surfman273", {"amber": "linen", "rope": "grey", "navy": "black", "flameCore": "lampCore"}]],
    captain: ["fig.extra285"],
    colonel: [["man.body", {"cloth": "lead", "tan": "black"}], ["man.arm.l", {"cloth": "lead"}], ["man.arm.r.down", {"cloth": "lead"}], ["man.wear.glengarry", {"navy": "black", "red": "lead"}], "man.held.blunt"],
    major: [["enc.pail275", {"grey": "navy", "cloth": "linen", "brass": "steel"}]],
    sapper: [["fig.wilf", {"cloth": "leather", "tan": "leather", "bone": "amber"}]],
    runner: [["fig.b281child", {"linen": "bluegl"}]],
    seer: ["enc.sleepw"],
    assassin: [["man.body", {"cloth": "straw", "tan": "straw"}], ["man.own.robe", {"robe": "straw"}], ["man.arm.l", {"cloth": "straw"}], ["man.arm.r.down", {"cloth": "straw"}], "man.own.barefeet", "man.hat.crazed", "man.blood.arm.r.down", "man.held.knife"],
    martyr: [["fig.clementine", {"green": "wine"}]],
    mine: ["furn.do.lonedoor"],
  },
  works: {
    warlord: ["furn.divingdress"],
    captain: [["fig.gardener286", {"brass": "copper"}]],
    colonel: ["mach.walker"],
    major: [["enc.bills272", {"linen": "leather", "grey": "navy", "chalk": "iron", "paper": "iron"}]],
    sapper: [["enc.oiler275", {"black": "green", "cloth": "green"}]],
    runner: [["item.automaton", {"brass": "frost"}]],
    seer: ["mach.sentinel"],
    assassin: [["item.engine", {"brass": "verd"}]],
    martyr: [["man.body", {"cloth": "red", "tan": "black"}], "man.arm.l", "man.arm.r.out", ["man.wear.goggles"], "item.flare"],
    mine: ["odd.oilcan"],
  },
  /* Wrenhaven Watch (proposal, docs/WATCH.md): slate civic coats, lantern amber, street iron traps.
   * Not wired in STARTS until the owner approves. Re-port after edits here. */
  watch: {
    warlord: [["fig.watchman", {"lampCore": "chalk"}]],
    captain: [["man.body", {"cloth": "lead", "tan": "black"}], "man.arm.l", "man.arm.r.out", "man.hat.ratcatcher", ["item.lamppole83", {"brass": "iron", "gilt": "brass"}]],
    colonel: [["enc.bellman276", {"wine": "lead", "brass": "iron", "cloth": "navy", "linen": "chalk", "verd": "brass", "wood": "wood", "gold": "brass"}]],
    major: ["fig.watcher"],
    sapper: [["man.body", {"cloth": "lead", "tan": "grey"}], "man.arm.l", "man.arm.r.down", "man.hat.machinist", ["item.snare", {"iron": "steel"}]],
    runner: [["fig.shutboy109", {"bone": "chalk", "linen": "lead"}], "man.lamp.hand"],
    seer: [["enc.daw271", {"grey": "lead", "iron": "navy"}]],
    assassin: [["enc.cat275", {"black": "lead"}]],
    martyr: [["man.body", {"cloth": "navy", "tan": "iron"}], ["man.bind.torso", {"linen": "iron"}], ["man.bind.legs", {"linen": "iron"}], "man.own.barefeet", "man.hat.crazed", "man.held.pole"],
    mine: ["feat.trap88"],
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
