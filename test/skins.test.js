'use strict';
/* The skins (docs/SKINS.md): every skin a painter and an accession, every figure of its side painted, the same each
 * time, and each opened by its own deed with its own expedition (the horrors' over every descent). */
const test = require('node:test');
const assert = require('node:assert');
global.self = global;
const C = require('../js/content.js');
const Run = require('../js/run.js');
require('../js/sprites.js');
require('../js/art-units.js');
require('../js/art-wrenhaven.js');
require('../js/art-watch.js');
require('../js/skins.js');
const FD = global.FD, S = FD.Sprites, LOOKS = FD.LOOKS;

const figures = party => Object.keys(FD.SpriteData).filter(n => (party === 'horrors' ? /^e_[a-z]+$/ : new RegExp(`^pp_${party}_[a-z]+$`)).test(n));

test('every skin has its painter, its accession and its words; every painter is a skin', () => {
  const ids = Object.keys(C.SKINS);
  assert.equal(ids.length, 18);
  assert.deepEqual(Object.keys(LOOKS).sort(), ids.slice().sort());
  for (const party of C.SEAL_PARTIES) assert.equal(ids.filter(id => C.SKINS[id].party === party).length, 2, `${party} has two skins`);
  assert.equal(ids.filter(id => C.SKINS[id].party === 'horrors').length, 2);
  for (const id of ids) {
    const K = C.SKINS[id], A = C.ACCESSIONS['skin:' + id];
    assert.ok(A && A.family === 'skin' && A.id === id, id);
    assert.equal(C.accessionRecord(A), K);
    assert.equal(C.accessionName(A), K.name);
    for (const f of ['name', 'short', 'text', 'deed']) assert.ok(typeof K[f] === 'string' && K[f].length, `${id}.${f}`);
    assert.equal(A.done({}), false, `${id} is sealed with no deeds`);
  }
});

test('a skin paints every figure of its side, both frames, the same size and the same each time', () => {
  for (const [id, K] of Object.entries(C.SKINS)) {
    const list = figures(K.party);
    assert.ok(list.length >= 10, `${id}: ${list.length} figures`);
    if (K.party === 'horrors') assert.ok(list.includes('e_hidden'), 'the face-down tile wears the horrors\' skin');
    for (const n of list) {
      const base = S.resolve(n), a = S.resolve(n + '~' + id), b = S.resolve(n + '~' + id);
      assert.ok(a && a.w === base.w && a.h === base.h && a.px.length === base.h, `${n}~${id}`);
      assert.deepEqual(a.px, b.px, `${n}~${id} paints the same each time`);
      assert.ok(a.px.some(r => r.some(Boolean)), `${n}~${id} is not blank`);
      assert.ok(S.has(n + '~' + id));
      // A skin that moves has a second frame on every figure; one that does not keeps the figure's own.
      const two = !!FD.SpriteData[n + '@2'] || LOOKS[id].moves;
      assert.equal(S.has(n + '~' + id + '@2'), two, `${n}~${id}@2`);
      if (two) assert.ok(S.resolve(n + '~' + id + '@2'), `${n}~${id}@2 paints`);
    }
  }
  // An unknown skin or figure is no drawing.
  assert.equal(S.resolve('pp_dig_captain~nothing'), null);
  assert.equal(S.has('pp_dig_captain~nothing'), false);
  assert.equal(S.resolve('pp_nobody_captain~bronze'), null);
});

test('honesty: the horrors\' skin paints the face-down tile one way, whoever is under it', () => {
  // Every hidden horror is drawn from the one tile; a skin paints it from its pixels alone, so two hidden horrors still
  // look alike (a skin is chosen for a side, never a piece).
  for (const id of ['pale', 'ink']) {
    const a = LOOKS[id].paint(S.resolve('e_hidden'), 0, 'e_hidden'), b = LOOKS[id].paint(S.resolve('e_hidden'), 0, 'e_hidden');
    assert.deepEqual(a.px, b.px);
  }
});

test('the deeds: each skin opens with its own expedition, the horrors\' over every descent', () => {
  const open = (startId, deeds, meta = { terrors: {}, unlocked: {} }) => Run.metaAfterEnd(meta, { startId, terror: 0, won: false, act: 3, deeds });
  const cases = {
    bronze: ['grandarmy', { killsOne: 12 }], ghost: ['grandarmy', { fiveFellMaster: 1 }],
    terracotta: ['dig', { dug: 10 }], amber: ['dig', { cleanMaster: 1 }],
    shadow: ['burglars', { unseenMaster: 1 }], engraving: ['burglars', { silverHeld: 500 }],
    drowned: ['order', { raised: 10 }], glass: ['order', { ritesRead: 12 }],
    plague: ['kennel', { armyMax: 30 }], stuffed: ['kennel', { killsDescent: 40 }],
    inkblot: ['asylum', { shakenMaster: 1 }], porcelain: ['asylum', { admitted: 4 }],
    blueprint: ['works', { partsEarned: 30 }], molten: ['works', { walkingEngine: 1 }],
    gaslight: ['watch', { trapKills: 5 }], silver: ['watch', { salvageHeld: 12 }],
  };
  for (const [id, [party, deeds]] of Object.entries(cases)) {
    assert.equal(open(party, deeds).accessions['skin:' + id], 1, `${id} with ${party}`);
    const other = party === 'dig' ? 'kennel' : 'dig';
    assert.ok(!open(other, deeds).accessions['skin:' + id], `${id} is not opened by ${other}`);
    const short = Object.fromEntries(Object.entries(deeds).map(([k, v]) => [k, v - 1]));
    assert.ok(!open(party, short).accessions['skin:' + id], `${id} wants its full deed`);
  }
  // The Pale Congregation: every master slain, over any number of descents.
  const masters = Object.keys(C.BOSSES);
  let meta = { terrors: {}, unlocked: {} };
  meta = open('dig', Object.fromEntries(masters.slice(0, 6).map(b => ['slay:' + b, 1])), meta);
  assert.ok(!meta.accessions['skin:pale']);
  assert.equal(Object.keys(meta.slain).length, 6);
  meta = open('order', Object.fromEntries(masters.slice(6).map(b => ['slay:' + b, 1])), meta);
  assert.equal(meta.accessions['skin:pale'], 1);
  // The Ink Below: come back up 25 times, with any expeditions.
  meta = { terrors: {}, unlocked: {}, wins: 23 };
  meta = Run.metaAfterEnd(meta, { startId: 'watch', terror: 0, won: true, act: 6, deeds: {} });
  assert.ok(!meta.accessions['skin:ink']);
  meta = Run.metaAfterEnd(meta, { startId: 'works', terror: 0, won: true, act: 6, deeds: {} });
  assert.equal(meta.wins, 25);
  assert.equal(meta.accessions['skin:ink'], 1);
});

test('the descent keeps the skins\' counts: silver held, what the fight paid, the army\'s best', () => {
  const run = Run.newRun({ seed: 5, start: 'burglars' });
  Run.silver(run, 600 - run.silver);
  Run.silver(run, -300);
  assert.equal(Run.deedsOf(run).silverHeld, 600, 'the most held, not what is left');
  const skirmish = { mode: 'skirmish', silver: 0 };
  Run.deed(skirmish, 'dug');
  assert.equal(skirmish.deeds, undefined);
});

test('a fight\'s end writes the skins\' deeds: the raised, the rites, the finds, the traps, a master\'s field', () => {
  const run = Run.newRun({ seed: 5, start: 'order' });
  const P = (id, owner, type, x) => Object.assign({ id, owner, type, alive: true, r: 0, c: 0, revealed: true }, x || {});
  const pieces = [
    P('a', 'player', 'major', { raisedBy: 'raise' }), P('b', 'player', 'sapper', { raisedBy: 'raise' }), P('m', 'player', 'mine'),
    ...['f1', 'f2', 'f3', 'f4', 'f5'].map(id => P(id, 'player', 'runner', { alive: false })), P('v', 'player', 'banner'),
    P('h1', 'enemy', 'major', { alive: false, killerId: 'm' }), P('h2', 'enemy', 'runner', { alive: false, killerId: 'a' }),
  ];
  const g = { pieces, reason: 'banner', moves: { player: 30 }, memo: {}, mods: { player: { shaken: true } } };
  const f = { kind: 'boss', boss: 'vigil', dug: 2, ritesUsed: ['a', 'b', 'c'], deeds: { probed: [], swaps: 0, earned: {} } };
  Run.endDeeds(run, f, g, true);
  const d = Run.deedsOf(run);
  assert.equal(d.raised, 2); assert.equal(d.ritesRead, 3); assert.equal(d.dug, 2); assert.equal(d.trapKills, 1);
  assert.equal(d.fiveFellMaster, 1); assert.equal(d.shakenMaster, 1);
  assert.ok(!d.cleanMaster && !d.unseenMaster);
  // Lost: the raised and the rites read still count; the rest asks for a won fight.
  const lost = Run.newRun({ seed: 5, start: 'order' });
  Run.endDeeds(lost, Object.assign({}, f, { deeds: { probed: [], swaps: 0, earned: {} } }), g, false);
  assert.deepEqual(Run.deedsOf(lost), { raised: 2, ritesRead: 3 });
});
