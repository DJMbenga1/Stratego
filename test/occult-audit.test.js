'use strict';
/* The occult audit (docs/ENGINE_REWORK.md section 10.5, phase 6c; docs/OCCULT_AUDIT.md): every rite and mutation judged
 * by "is it worth its sanity beside a free tactic?", and those that failed grown. The Stolen Second, the Unfinished
 * Gesture, the Borrowed Eye and the Procession are tested in test/occult-rites.test.js; Borrowed Limbs and Empty Flesh
 * in test/occult-builds.test.js. Here: the three first action rites, the Nameless Pursuit, the Unseen Mouth, and the
 * audit's page against the game's own lists. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Engine = require('../js/engine.js');
const C = require('../js/content.js');

function hand(player, enemy, mods) {
  const s = Engine.createGame('skirmish');
  s.pieces = [];
  const mk = (id, owner, [type, r, c, extra]) => Object.assign({ id, owner, type, r, c, alive: true, revealed: true, seen: 'fight', mask: null, moved: false, movedFar: false,
    far: 0, steps: 0, lastFrom: null, quirks: [], moveOnce: 0, kills: 0, unit: owner === 'player' ? 'u' + id : null }, extra || {});
  player.forEach((x, i) => s.pieces.push(mk('p' + i, 'player', x)));
  enemy.forEach((x, i) => s.pieces.push(mk('e' + i, 'enemy', x)));
  s.phase = 'battle';
  s.turn = 'player';
  for (const side of ['player', 'enemy']) {
    s.armies[side] = {};
    for (const p of s.pieces.filter(q => q.owner === side)) s.armies[side][p.type] = (s.armies[side][p.type] || 0) + 1;
  }
  Object.assign(s.mods.player, { xf_grants: 1, xf_riteActions: 1, rite: 3 }, mods || {});
  Engine.fillUses(s);
  return s;
}
const go = (s, id, r, c) => Engine.applyMove(s, { pieceId: id, r, c });
const bank = s => (s.memo.player && s.memo.player.bank) || [];
const fired = (ev, rule) => (ev.fired || []).filter(e => e.rule === rule);
const armed = s => (s.extra.player && s.extra.player.armed) ? s.extra.player : null;
const read = (s, t) => { const ev = Engine.useAction(s, 'player', 'rite', t); assert.ok(ev, t.id + ' is read'); return ev; };

test('the first action rites keep two each: the Hastened Step two maneuvers, the Drawn Blade two tactical actions, the Opened Eye two Recons', () => {
  for (const [id, type] of [['hastenedStep', 'step'], ['drawnBlade', 'strike'], ['openedEye', 'recon']]) {
    const s = hand([['major', 4, 2], ['banner', 6, 6]], [['colonel', 0, 2], ['banner', 0, 0]]);
    read(s, { id, piece: 'p0' });
    const kept = bank(s).filter(b => b.rite === id);
    assert.equal(kept.length, 1, id + ': one entry');
    assert.equal(kept[0].n, 2, id + ': two');
    assert.equal(kept[0].type, type, id);
    assert.match(C.RITES[id].text, /two/, id + ' prints it');
  }
});

test('the Nameless Pursuit: for the rest of the fight, each horror its piece destroys by attacking gives it a tactical action', () => {
  const s = hand([['warlord', 4, 2], ['banner', 6, 6]], [['runner', 3, 2], ['seer', 2, 2], ['colonel', 0, 5], ['banner', 0, 0]]);
  const ev = read(s, { id: 'namelessPursuit', piece: 'p0' });
  assert.ok(Engine.byId(s, 'p0').revealed, 'it is revealed');
  assert.ok(bank(s).some(b => b.src === 'namelessPursuit' && b.type === 'advance'), 'the advance kept, as before');
  assert.equal(C.firedText(fired(ev, 'namelessPursuit')[0], 'player', s), 'The Nameless Pursuit: a revealed piece keeps a maneuver, then a tactical action, and hunts for the rest of the fight.');
  const a = go(s, 'p0', 3, 2);
  assert.equal(a.attack.result, 'attacker');
  assert.deepEqual(fired(a, 'namelessPursuit').map(e => e.data.kind), ['on']);
  assert.ok(armed(s) && armed(s).src === 'namelessPursuit' && armed(s).lock.only === 'p0', 'a tactical action for it');
  // Turns later (the action declined): it hunts still.
  s.extra.player = null;
  s.turn = 'player';
  s.moves.player = 3;
  s.movedThisTurn = { player: [], enemy: [] };
  const c = go(s, 'p0', 2, 2);
  assert.equal(c.attack.result, 'attacker');
  assert.equal(fired(c, 'namelessPursuit').length, 1, 'again, turns later');
  // Another piece's kill: nothing.
  const t = hand([['warlord', 4, 2], ['major', 4, 5], ['banner', 6, 6]], [['runner', 3, 5], ['colonel', 0, 5], ['banner', 0, 0]]);
  read(t, { id: 'namelessPursuit', piece: 'p0' });
  const d = go(t, 'p1', 3, 5);
  assert.equal(d.attack.result, 'attacker');
  assert.equal(fired(d, 'namelessPursuit').length, 0);
});

test('the Unseen Mouth feeds each time, no longer once a fight', () => {
  const s = hand([['warlord', 4, 2, { quirks: ['unseenMouth'] }], ['banner', 6, 6]], [['captain', 3, 2], ['colonel', 2, 2], ['banner', 0, 0]]);
  const a = go(s, 'p0', 3, 2);
  assert.equal(a.attack.result, 'attacker');
  assert.deepEqual(fired(a, 'unseenMouth').map(e => e.data.kind), ['mouth']);
  s.extra.player = null;
  s.turn = 'player';
  s.moves.player = 1;
  s.movedThisTurn = { player: [], enemy: [] };
  const b = go(s, 'p0', 2, 2);
  assert.equal(b.attack.result, 'attacker');
  assert.deepEqual(fired(b, 'unseenMouth').map(e => e.data.kind), ['mouth'], 'a second feeding in the fight');
  assert.doesNotMatch(C.MUTATIONS.unseenMouth.text, /once a fight/i);
});

test('the audit page judges every rite and every mutation, and its grown ones print their new rules', () => {
  const page = fs.readFileSync(path.join(__dirname, '..', 'docs', 'OCCULT_AUDIT.md'), 'utf8');
  const plain = t => t.replace(/[’']/g, "'");
  for (const R of Object.values(C.RITES)) assert.ok(plain(page).includes('| ' + plain(R.name) + ' |'), 'rite ' + R.name);
  for (const M of Object.values(C.MUTATIONS)) assert.ok(plain(page).includes('| ' + plain(M.name) + ' |'), 'mutation ' + M.name);
  assert.match(C.RITES.stolenSecond.text, /three tactical actions/);
  assert.match(C.RITES.borrowedEye.text, /three Recons/);
  assert.match(C.RITES.unfinishedGesture.text, /goes on while it wins/);
  assert.match(C.RITES.procession.text, /tactical action/);
  assert.match(C.RITES.namelessPursuit.text, /rest of the fight/);
  assert.match(C.MUTATIONS.borrowedLimbs.text, /each turn/);
  assert.match(C.MUTATIONS.emptyFlesh.text, /tactical action/);
  assert.equal(Engine.GRANT_SOURCES.emptyFlesh.type, 'act');
  assert.equal(Engine.GRANT_SOURCES.procession.type, 'act');
});
