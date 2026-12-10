'use strict';
/* The accessions register (docs/ACCESSIONS.md): deeds kept in a descent, the meta's seals, what they open, and the
 * draws that leave a sealed accession out. */
const test = require('node:test');
const assert = require('node:assert');
const C = require('../js/content.js');
const Engine = require('../js/engine.js');
const Run = require('../js/run.js');

const FAMILIES = ['relic', 'tactic', 'rite', 'mutation', 'pact', 'lore', 'event', 'variant', 'badge', 'skin'];

test('the register: every accession names its family, its deed and how it is done', () => {
  const keys = Object.keys(C.ACCESSIONS);
  assert.ok(keys.length >= 60, `${keys.length} accessions`);
  for (const [k, A] of Object.entries(C.ACCESSIONS)) {
    assert.equal(A.key, k);
    assert.ok(FAMILIES.includes(A.family), k);
    assert.ok(typeof A.deed === 'string' && /\.$/.test(A.deed), k);
    assert.equal(typeof A.done, 'function', k);
    assert.equal(A.done({}), false, `${k} is sealed with no deeds`);
  }
});

test('deeds: kept only in a descent, counted, and the most kept where it is a best', () => {
  const run = Run.newRun({ seed: 3, start: 'grandarmy' });
  Run.deed(run, 'stroke'); Run.deed(run, 'stroke');
  Run.deedMax(run, 'eliteFloors', 2); Run.deedMax(run, 'eliteFloors', 1);
  assert.deepEqual(Run.deedsOf(run), { stroke: 2, eliteFloors: 2 });
  const skirmish = { mode: 'skirmish' };
  Run.deed(skirmish, 'stroke');
  assert.equal(skirmish.deeds, undefined);
});

test('the meta: a descent\'s deeds and the seals open their accessions, won or lost, once', () => {
  let meta = { terrors: {}, unlocked: {} };
  meta = Run.metaAfterEnd(meta, { startId: 'grandarmy', terror: 0, won: false, act: 2, deeds: { 'slay:restorer': 1, stroke: 1 } });
  for (const k of ['restorers_thread', 'takenMantle', 'reapers_ledger', 'manyMouths']) assert.equal(meta.accessions[k], 1, k);
  assert.deepEqual(meta.lastAccessioned.slice().sort(), ['manyMouths', 'reapers_ledger', 'restorers_thread', 'takenMantle']);
  // A win at Terror 3 with the Grand Army: its Terror 1 event, its Terror 3 variant and the Hunter's Covenant (any seal).
  meta = Run.metaAfterEnd(meta, { startId: 'grandarmy', terror: 3, won: true, act: 6, deeds: {} });
  for (const k of ['event:regimentalReunion', 'variant:grandarmy', 'huntersCovenant']) assert.equal(meta.accessions[k], 1, k);
  assert.ok(!meta.accessions['gilt:grandarmy']);
  assert.ok(!meta.lastAccessioned.includes('restorers_thread'), 'what was open is not opened again');
});

test('a fight\'s end writes its deeds: the Breach inside ten rounds, a master slain awake under a glass', () => {
  const run = Run.newRun({ seed: 5, start: 'grandarmy' });
  const P = (id, owner, type, x) => Object.assign({ id, owner, type, alive: true, r: 0, c: 0 }, x || {});
  const pieces = [
    P('a', 'player', 'major'), P('b', 'player', 'sapper'), P('c', 'player', 'runner'), P('d', 'player', 'mine'), P('e', 'player', 'seer'),
    P('f', 'player', 'assassin', { alive: false }), P('v', 'player', 'banner'),
    P('h', 'enemy', 'warlord', { alive: false }),
  ];
  const g = { pieces, reason: 'breach', moves: { player: 9 }, memo: { enemy: { shelves: { changes: 2 } } }, awake: true };
  const f = { kind: 'boss', boss: 'curator', ordeals: [{ id: 'lookingGlass' }], houseTook: 8,
    deeds: { probed: ['h'], swaps: 3, earned: { 4: 3 }, sig: true, oneSeven: true, trapOne: true, manuscript: true } };
  Run.endDeeds(run, f, g, true);
  const d = Run.deedsOf(run);
  for (const k of ['winBy:breach', 'breachTen', 'oneStruckSeven', 'trapTookOne', 'probedFell', 'unseenFive', 'houseEight', 'shelvesTwice',
    'swapsThree', 'earnedTurn', 'slay:curator', 'wokeSlain', 'masterGlass', 'signatureMaster', 'manuscript']) assert.ok(d[k] >= 1, k);
  assert.ok(!d.allShown && !d.fiveFellWon && !d.familyWin);
  // A lost fight keeps only the manuscript read.
  const lost = Run.newRun({ seed: 5, start: 'grandarmy' });
  Run.endDeeds(lost, Object.assign({}, f, { deeds: Object.assign({}, f.deeds) }), g, false);
  assert.deepEqual(Run.deedsOf(lost), { manuscript: 1 });
});

test('the draws: a sealed accession is dealt only once it is open (the owner plays with every one open)', () => {
  const sealedRelics = Object.values(C.ACCESSIONS).filter(A => A.family === 'relic' && C.RELICS[A.id]).map(A => A.id);
  // Nine since the relic audit took nineteen of them out of the game with their relics (docs/ACCESSIONS.md).
  assert.ok(sealedRelics.length >= 8, 'the register seals its relics');
  const closed = Run.newRun({ seed: 2, start: 'grandarmy' }), open = Run.newRun({ seed: 2, start: 'grandarmy', unlocks: 'all' });
  closed.act = open.act = 4;
  const poolClosed = Run.relicPool(closed), poolOpen = Run.relicPool(open);
  for (const id of sealedRelics) assert.ok(!poolClosed.includes(id), `${id} sealed`);
  assert.ok(sealedRelics.some(id => poolOpen.includes(id)), 'open, they are dealt');
  const one = Run.newRun({ seed: 2, start: 'grandarmy', unlocks: { [C.RELICS[sealedRelics[0]].unlock]: 1 } });
  one.act = 4;
  assert.equal(Run.unlockOpen(one, C.RELICS[sealedRelics[0]]), true);
});

test('the noted deeds of a fight: Heroic Defences, two at a stroke, three ambushes', () => {
  const run = Run.newRun({ seed: 7, start: 'grandarmy' });
  const g = { pieces: [{ id: 'x', owner: 'enemy', type: 'major', alive: false }, { id: 'y', owner: 'enemy', type: 'runner', alive: false }], extra: {} };
  run.fight = { game: g, ambushes: 3 };
  Run.noteDeeds(run, { side: 'enemy', type: 'colonel', attack: { result: 'defender', defType: 'sapper' }, fired: [] }, null, 0, null);
  Run.noteDeeds(run, { side: 'player', type: 'warlord', fired: [] }, new Set(['x', 'y']), 0, null);
  const d = Run.deedsOf(run);
  assert.equal(d.heroic, 1);
  assert.equal(d.stroke, 1);
  assert.equal(d.ambushThree, 1);
  assert.ok(Engine.MANY > 0);
});
