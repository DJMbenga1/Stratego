/* The one-copy outcome fixture's cases (docs/STACKING.md 12, item 5): every pair of types with nothing, with each single
 * ability or mod on either side, and with every pair of them on the same side; then 200,000 seeded combinations of
 * the rest. Engine.outcome is asked each case with the mods set to `true` (as authored before the stacking pass) and
 * to 1 (as relicEffects writes them since): with one copy of everything, every result must stay what it was. */
'use strict';
const Engine = require('../../js/engine.js');

const QUIRKS = ['sense', 'slayer', 'iron', 'steady', 'grudge', 'barbed'];
const MODS = ['tomeWarded', 'wardsHold', 'assassinKillsCaptain', 'engineFive', 'tiesWin', 'captainTies', 'warlordTies', 'saltCircle'];
const ITEMS = QUIRKS.map(q => ({ q })).concat(MODS.map(m => ({ m })));
const RANDOM = 200000;
const CODE = { attacker: 0, defender: 1, both: 2, capture: 3 };
const ALPHA = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

function mulberry(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
// The opts for one case: a list of item indexes on each side; `flag` is the value a mod is set to (true or 1).
function optsOf(attItems, defItems, flag) {
  const side = items => {
    const mods = Object.assign({}, Engine.MOD_DEFAULTS), quirks = [], uses = {};
    for (const i of items) {
      const it = ITEMS[i];
      if (it.q) quirks.push(it.q);
      else { mods[it.m] = flag; if (it.m === 'saltCircle') uses.saltCircle = 1; }
    }
    return { mods, quirks, uses };
  };
  const a = side(attItems), d = side(defItems);
  return { attMods: a.mods, defMods: d.mods, attQuirks: a.quirks, defQuirks: d.quirks, attUses: a.uses, defUses: d.uses };
}
// Every case, in order: [att, def, attItems, defItems].
function* cases() {
  const T = Engine.TYPES, n = ITEMS.length;
  for (const att of T) for (const def of T) {
    yield [att, def, [], []];
    for (let i = 0; i < n; i++) { yield [att, def, [i], []]; yield [att, def, [], [i]]; }
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) { yield [att, def, [i, j], []]; yield [att, def, [], [i, j]]; }
  }
  const r = mulberry(20261202);
  const pickSet = () => { const out = []; for (let i = 0; i < n; i++) if (r() < 0.25) out.push(i); return out; };
  for (let k = 0; k < RANDOM; k++) {
    const att = T[Math.floor(r() * T.length)], def = T[Math.floor(r() * T.length)];
    yield [att, def, pickSet(), pickSet()];
  }
}
// The results of every case as one packed string (three results a character).
function run(flag) {
  const codes = [];
  for (const [att, def, a, d] of cases()) {
    const res = Engine.outcome(att, def, optsOf(a, d, flag));
    if (!(res in CODE)) throw new Error('Unknown result ' + res);
    codes.push(CODE[res]);
  }
  let s = '';
  for (let i = 0; i < codes.length; i += 3) s += ALPHA[(codes[i] || 0) * 16 + (codes[i + 1] || 0) * 4 + (codes[i + 2] || 0)];
  return { count: codes.length, packed: s };
}
module.exports = { ITEMS, cases, optsOf, run, ALPHA, CODE };
