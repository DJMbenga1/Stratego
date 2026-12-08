'use strict';
/* The accessions, batch D (docs/ACCESSIONS.md; docs/UNLOCKS_AUDIT.md 5.6): four mutations, the Register's new flesh
 * (the Taken Mantle, the Mirrored Flesh, the Glass Skin, the Many Mouths). Their rules are js/occult.js, their ranks the
 * engine's growth (js/engine.js). Built positions on the 6x6 skirmish board (lakes at (2,1) (3,1) (2,4) (3,4)); the
 * player's back row is row 5. */
const test = require('node:test');
const assert = require('node:assert/strict');
const Engine = require('../js/engine.js');
const C = require('../js/content.js');
const Run = require('../js/run.js');
const { INFO } = Engine;

function setup(player, enemy) {
  const P = Engine.PRESETS.skirmish;
  const s = Engine.createGame(Object.assign({}, P, { armies: { player: P.army, enemy: P.army }, combat: {} }));
  s.pieces = [];
  let i = 0;
  for (const [type, r, c, x] of player) s.pieces.push(Object.assign(piece('p' + i++, 'player', type, r, c), x || {}));
  i = 0;
  for (const [type, r, c, x] of enemy) s.pieces.push(Object.assign(piece('e' + i++, 'enemy', type, r, c), x || {}));
  for (const side of ['player', 'enemy']) {
    s.armies[side] = {};
    for (const p of s.pieces) if (p.owner === side) s.armies[side][p.type] = (s.armies[side][p.type] || 0) + 1;
  }
  s.phase = 'battle'; s.turn = 'player';
  Engine.fillUses(s);
  return s;
}
function piece(id, owner, type, r, c) {
  return { id, owner, type, r, c, alive: true, revealed: false, mask: null, moved: false, movedFar: false,
    lastFrom: null, quirks: [], moveOnce: 0, kills: 0, unit: null, withdraws: 0, withdrawFrom: [] };
}
const byId = (s, id) => Engine.byId(s, id);
const go = (s, id, r, c) => Engine.applyMove(s, { pieceId: id, r, c });
const fired = (ev, rule) => ((ev && ev.fired) || []).filter(e => e.rule === rule);
// The enemy's turn passes with a step of a piece kept out of the way (its runner, on (0,4), steps to (0,3) and back).
const pass = (s, id) => { const p = byId(s, id), c = p.c === 4 ? 3 : 4; go(s, id, p.r, c); };
const ICONS = (() => { const root = { FD: {} }; new Function('self', require('fs').readFileSync(require('path').join(__dirname, '../js/art-icons.js'), 'utf8').replace(/\}\)\(typeof self[^)]*\);\s*$/, '})(self);'))(root); return root.FD.SpriteData; })();

const NEW = ['takenMantle', 'mirroredFlesh', 'glassSkin', 'manyMouths'];

test('batch D: four mutations, printed and priced, flesh, one copy only, a 12x12 icon each, sealed in the Register', () => {
  for (const id of NEW) {
    const m = C.MUTATIONS[id];
    assert.ok(m && m.name && m.text && m.price >= 10, id);
    assert.ok(m.flesh, id + ' is a change of the flesh');
    assert.equal(m.stack.kind, 'custom'); assert.equal(m.stack.max, 1);
    assert.ok(C.QUIRKS[id] && C.QUIRKS[id].only === 'mutation');
    assert.ok(Engine.MUTATION_IDS.includes(id));
    assert.ok(ICONS[m.icon] && ICONS[m.icon].rows.length === 12 && ICONS[m.icon].rows.every(r => r.length === 12), id + ' has its icon');
    assert.equal(m.unlock, id, id + ' sealed in the register');
    assert.ok(C.RULE_NAMES[id], id + ' names its rule');
    assert.ok(C.mutationFits(id, 'major', 'grandarmy', []));
    assert.ok(!C.mutationFits(id, 'warlord', 'works', []) || !(C.STARTS.works.machines || []).includes('warlord'), id + ' never a machine');
  }
  assert.equal(C.MUTATIONS.takenMantle.grief, 2);
  assert.equal(C.MUTATIONS.manyMouths.grief, 2);
  // Sealed until the deed, open with the Register opened.
  const sealed = Run.newRun({ seed: 3, start: 'grandarmy' }), open = Run.newRun({ seed: 3, start: 'grandarmy', unlocks: 'all' });
  for (const id of NEW) {
    assert.equal(Run.openIds(sealed, C.MUTATIONS).includes(id), false, id + ' sealed');
    assert.ok(Run.openIds(open, C.MUTATIONS).includes(id), id + ' open');
  }
  // Their falls cost more: the grief of the Mantle and the Mouths on top of every mutated soldier's one.
  const run = Run.newRun({ seed: 3, start: 'grandarmy', unlocks: 'all' });
  assert.equal(Run.tollNow(run, 'major', ['takenMantle']), Run.tollNow(run, 'major', ['glassSkin']) + 2);
});

test('the Taken Mantle: a 1 that strikes down their 7 fights as a 7 for the rest of the fight, and beats their 6', () => {
  const s = setup([['assassin', 4, 0, { quirks: ['takenMantle'] }], ['banner', 5, 5]],
    [['warlord', 3, 0], ['captain', 2, 0], ['runner', 0, 4], ['banner', 0, 0]]);
  const ev = go(s, 'p0', 3, 0);
  assert.ok(!byId(s, 'e0').alive, 'the strike takes the 7');
  assert.equal(fired(ev, 'takenMantle').length, 1);
  assert.equal(byId(s, 'p0').combatMark.mantle, 7);
  pass(s, 'e2');
  const ev2 = go(s, 'p0', 2, 0);
  assert.equal(ev2.attack.result, 'attacker', 'a 1 wearing the 7 beats a 6');
  assert.ok(!byId(s, 'e1').alive);
  assert.equal(fired(ev2, 'takenMantle').length, 0, 'a lower horror lends nothing');
  // Without the mutation the 1 loses to the 6.
  const t = setup([['assassin', 3, 0], ['banner', 5, 5]], [['captain', 2, 0], ['runner', 0, 4], ['banner', 0, 0]]);
  assert.equal(go(t, 'p0', 2, 0).attack.result, 'defender');
});

test('the Mirrored Flesh: its first attack on a horror that moves is fought at its rank turned, then one rank lower', () => {
  // A 2 (the seer) fights its first clash as a 6: it beats their 5.
  const s = setup([['seer', 4, 0, { quirks: ['mirroredFlesh'] }], ['banner', 5, 5]],
    [['colonel', 3, 0], ['seer', 2, 0], ['runner', 0, 4], ['banner', 0, 0]]);
  const ev = go(s, 'p0', 3, 0);
  assert.equal(ev.attack.result, 'attacker', 'a 2 turned is a 6');
  assert.equal(fired(ev, 'mirroredFlesh').length, 1);
  assert.equal(fired(ev, 'mirroredFlesh')[0].data.turned, 6);
  assert.equal(byId(s, 'p0').combatMark.mirror, 1);
  pass(s, 'e2');
  // Then it fights a rank lower: their 2 beats it.
  const ev2 = go(s, 'p0', 2, 0);
  assert.equal(ev2.attack.result, 'defender', 'one rank lower after the mirror');
  // A trap never spends the mirror (a 3 clears it, as ever) and its first clash with a mover still turns.
  const t = setup([['sapper', 4, 0, { quirks: ['mirroredFlesh'] }], ['banner', 5, 5]],
    [['mine', 3, 0], ['major', 2, 0], ['runner', 0, 4], ['banner', 0, 0]]);
  assert.equal(go(t, 'p0', 3, 0).attack.result, 'attacker');
  assert.ok(!(byId(t, 'p0').combatMark && byId(t, 'p0').combatMark.mirror), 'a trap spends nothing');
  pass(t, 'e2');
  assert.equal(go(t, 'p0', 2, 0).attack.result, 'attacker', 'a 3 turned is a 5, over their 4');
  // A 7 turned is a 1: its first clash is its weakest.
  const u = setup([['warlord', 4, 0, { quirks: ['mirroredFlesh'] }], ['banner', 5, 5]], [['seer', 3, 0], ['runner', 0, 4], ['banner', 0, 0]]);
  assert.equal(go(u, 'p0', 3, 0).attack.result, 'defender', 'a 7 turned is a 1');
});

test('the Glass Skin: it starts face up; when it beats a horror, the hidden horrors of that rank beside it are shown', () => {
  const s = setup([['captain', 4, 2, { quirks: ['glassSkin'] }], ['banner', 5, 5]],
    [['major', 3, 2], ['major', 2, 2], ['colonel', 3, 3], ['major', 1, 2], ['runner', 0, 4], ['banner', 0, 0]]);
  Engine.fire(s, 'fightStart', {});
  assert.ok(byId(s, 'p0').revealed, 'face up from the start');
  assert.equal(byId(s, 'p0').seen, 'start');
  const ev = go(s, 'p0', 3, 2);
  assert.equal(ev.attack.result, 'attacker');
  const glass = fired(ev, 'glassSkin');
  assert.equal(glass.length, 1);
  assert.equal(glass[0].data.rank, 4);
  assert.ok(byId(s, 'e1').revealed, 'the 4 beside it is shown');
  assert.ok(!byId(s, 'e2').revealed, 'a 5 beside it stays hidden');
  assert.ok(!byId(s, 'e3').revealed, 'a 4 further off stays hidden');
  // In defence too: a 4 of theirs attacks it and loses; the other hidden 4 beside it is shown.
  const t = setup([['captain', 3, 2, { quirks: ['glassSkin'], revealed: true }], ['banner', 5, 5]],
    [['major', 2, 2], ['major', 3, 3], ['runner', 0, 4], ['banner', 0, 0]]);
  t.turn = 'enemy';
  const ev2 = go(t, 'e0', 3, 2);
  assert.equal(ev2.attack.result, 'defender');
  assert.ok(byId(t, 'e1').revealed, 'the other 4 is shown');
  assert.equal(fired(ev2, 'glassSkin')[0].side, 'player');
});

test('the Many Mouths: when its attack wins, the highest shown lower horror beside it falls too; it never draws back', () => {
  const s = setup([['captain', 4, 2, { quirks: ['manyMouths'] }], ['banner', 5, 5]],
    [['major', 3, 2], ['sapper', 2, 2, { revealed: true }], ['colonel', 3, 3, { revealed: true }], ['runner', 0, 4], ['banner', 0, 0]]);
  const alive = s.pieces.filter(p => p.owner === 'enemy' && p.alive).length;
  const ev = go(s, 'p0', 3, 2);
  assert.equal(ev.attack.result, 'attacker');
  const m = fired(ev, 'manyMouths');
  assert.equal(m.length, 1);
  assert.ok(!byId(s, 'e2').alive, 'the shown 5, the highest lower one, falls too');
  assert.ok(byId(s, 'e1').alive, 'the shown 3 is passed over for the 5');
  assert.equal(s.pieces.filter(p => p.owner === 'enemy' && p.alive).length, alive - 2, 'two at a stroke');
  // A hidden horror beside it is never eaten, nor a shown one of its rank or higher.
  const t = setup([['captain', 4, 2, { quirks: ['manyMouths'] }], ['banner', 5, 5]],
    [['major', 3, 2], ['sapper', 2, 2], ['captain', 3, 3, { revealed: true }], ['runner', 0, 4], ['banner', 0, 0]]);
  const ev2 = go(t, 'p0', 3, 2);
  assert.equal(fired(ev2, 'manyMouths').length, 0);
  assert.ok(byId(t, 'e1').alive && byId(t, 'e2').alive);
  // It never draws back: a seer with Many Mouths does not withdraw from a losing attack.
  const u = setup([['seer', 4, 2, { quirks: ['manyMouths'], withdraws: 1 }], ['banner', 5, 5]], [['major', 3, 2], ['runner', 0, 4], ['banner', 0, 0]]);
  assert.equal(Engine.drawsBack(u, byId(u, 'p0'), 'defender'), false);
  const ev3 = go(u, 'p0', 3, 2);
  assert.equal(ev3.attack.result, 'defender');
  assert.ok(!byId(u, 'p0').alive, 'it falls');
});

test('the horrors never read the new flesh of a hidden soldier, and see a shown one’s marks', () => {
  const s = setup([['assassin', 4, 0, { quirks: ['takenMantle'] }], ['major', 5, 0, { quirks: ['mirroredFlesh'] }], ['banner', 5, 5]],
    [['warlord', 3, 0], ['runner', 0, 4], ['banner', 0, 0]]);
  let v = Engine.viewFor(s, 'enemy');
  assert.deepEqual(v.pieces.find(p => p.id === 'p1').quirks, [], 'a hidden soldier’s flesh is its own');
  go(s, 'p0', 3, 0);
  v = Engine.viewFor(s, 'enemy');
  const p0 = v.pieces.find(p => p.id === 'p0');
  assert.equal(p0.type, 'assassin');
  assert.equal(p0.combatMark && p0.combatMark.mantle, 7, 'the mantle a clash showed is public');
});
