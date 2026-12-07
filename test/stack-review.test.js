'use strict';
/* The stacking pass's review: the findings two reviewers made of the rules and doublers stages, each with its
 * regression check. Fleet x2 under the Fallen Officer’s Sword (one afterMove, two arms), Stand down after a Fleet run (the holder's
 * only), an equal-rank Giant-killer against Ironclad, the Hand Mirror x2's switch and the coach's left-over tip()
 * calls on the fight screen, and the Witch Bottle's line under the Twin Glass. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const Engine = require('../js/engine.js');
const C = require('../js/content.js');
const Run = require('../js/run.js');

// The hand-set fight of stack-rules.test.js (the 'battle' preset; lakes at [3,2], [4,2], [3,5], [4,5]).
function hand(player, enemy, mods) {
  const s = Engine.createGame('battle');
  s.pieces = [];
  const mk = (id, owner, [type, r, c, quirks]) => ({ id, owner, type, r, c, alive: true, revealed: false, seen: null, mask: null, moved: false, movedFar: false,
    far: 0, steps: 0, lastFrom: null, quirks: quirks || [], moveOnce: 0, kills: 0, unit: null, withdraws: 0, withdrawFrom: [] });
  player.forEach((x, i) => s.pieces.push(mk('p' + i, 'player', x)));
  enemy.forEach((x, i) => s.pieces.push(mk('e' + i, 'enemy', x)));
  const count = side => { const a = {}; for (const p of s.pieces) if (p.owner === side) a[p.type] = (a[p.type] || 0) + 1; return a; };
  s.armies = { player: count('player'), enemy: count('enemy') };
  Object.assign(s.mods.player, (mods && mods.player) || {});
  Object.assign(s.mods.enemy, (mods && mods.enemy) || {});
  s.phase = 'battle'; s.turn = 'player';
  for (const p of s.pieces) { p.withdrawFrom = Engine.withdrawSources(s, p); p.withdraws = p.withdrawFrom.length; }
  Engine.fillUses(s);
  return s;
}
const mirrorSpec = spec => spec.map(([t, r, c, q]) => [t, 7 - r, c, q]);
const flip = o => o && { player: o.enemy, enemy: o.player };
function both(player, enemy, mods, fn) {
  fn(hand(player, enemy, mods), 'player', 'enemy', 'p', 'e', 1);
  fn(hand(mirrorSpec(enemy), mirrorSpec(player), flip(mods)), 'enemy', 'player', 'e', 'p', -1);
}
const fired = (ev, rule) => ev.fired.filter(e => e.rule === rule);
const byId = (s, id) => Engine.byId(s, id);
const moveTo = (s, id, r, c) => Engine.applyMove(s, { pieceId: id, r, c });
const turnTo = (s, side) => { s.turn = side; s.movedThisTurn = { player: [], enemy: [] }; s.extra = { player: null, enemy: null }; };

// A 4 with Fleet x2 at (5,0) beside a 5; their 6 at (4,1) takes the 5, and the 4 may avenge.
const FLEET_V = [['major', 5, 0, ['fleet', 'fleet']], ['colonel', 5, 1], ['banner', 7, 7]];
const THEIRS = [['captain', 4, 1], ['banner', 0, 7]];

test('Fleet x2 stands aside for an owed the Fallen Officer’s Sword move: the avenger moves again, then may run again (both sides)', () => {
  both(FLEET_V, THEIRS, { player: { vengeance: 1 } }, (s, me, them, P, E, d) => {
    turnTo(s, them);
    assert.equal(moveTo(s, E + '0', byId(s, P + '1').r, 1).attack.result, 'attacker');
    assert.equal(s.turn, me);
    const a = byId(s, P + '0');
    const ev = moveTo(s, a.id, a.r - 2 * d, 0);        // a run of two that does not attack
    assert.equal(fired(ev, 'vengeance').length, 1);
    assert.equal(fired(ev, 'fleet').length, 0, 'Fleet does not take the place of the Fallen Officer’s Sword’s move');
    assert.equal(s.extra[me].src, 'vengeance');
    assert.ok(!s.extra[me].standDown, 'the Fallen Officer’s Sword move cannot be refused');
    assert.ok(!a.fleetRuns, 'the Fleet charge is kept');
    assert.equal(Engine.viewFor(s, them).extra[me] != null, true, 'the Fallen Officer’s Sword’s public move is in the other side\'s view');
    const ev2 = moveTo(s, a.id, a.r - 2 * d, 0);       // the Fallen Officer’s Sword move, a run again: now Fleet's run again
    assert.equal(fired(ev2, 'fleet').length, 1);
    assert.equal(s.extra[me].src, 'fleet');
    assert.equal(a.fleetRuns, 1);
    assert.equal(s.turn, me);
  });
});

test('Fleet x2 does not cut the Fallen Officer’s Sword x2 chain short: every link is armed; the horrors\' Fleet stays inside three moves a turn, yours runs on', () => {
  both(FLEET_V, THEIRS, { player: { vengeance: 2 } }, (s, me, them, P, E, d) => {
    turnTo(s, them);
    moveTo(s, E + '0', byId(s, P + '1').r, 1);
    const a = byId(s, P + '0');
    const srcs = [];
    // Runs of one square along column 0 never fire Fleet; the chain is 1 + 2 moves.
    while (s.turn === me && srcs.length < 6) {
      moveTo(s, a.id, a.r - d, 0);
      srcs.push(s.extra[me] ? s.extra[me].src : null);
    }
    assert.deepEqual(srcs, ['vengeance', 'vengeance', null]);
    // The same chain made by runs of two: every link stands, and Fleet arms only after the last one.
    const s2 = hand(me === 'player' ? FLEET_V : mirrorSpec(THEIRS), me === 'player' ? THEIRS : mirrorSpec(FLEET_V), me === 'player' ? { player: { vengeance: 2 } } : { enemy: { vengeance: 2 } });
    turnTo(s2, them);
    moveTo(s2, E + '0', byId(s2, P + '1').r, 1);
    const b = byId(s2, P + '0'), r0 = b.r, seq = [];
    for (const [r, c] of [[r0 - 2 * d, 0], [r0 - 4 * d, 0], [r0 - 4 * d, 2]]) {
      const ev = moveTo(s2, b.id, r, c);
      assert.ok(ev && !ev.attack, 'a run of two');
      seq.push(s2.extra[me] ? s2.extra[me].src : null);
    }
    if (me === 'enemy') {
      // Three moves made: the horrors' Fleet run again is inside their three moves a turn, so none is armed, and no
      // charge is spent.
      assert.deepEqual(seq, ['vengeance', 'vengeance', null]);
      assert.equal(s2.turn, them);
      assert.ok(!b.fleetRuns, 'the Fleet charge is kept for a later turn');
    } else {
      // Your turn has no cap of moves (the owner, 7 December 2026): the last run of two arms Fleet and spends a charge.
      assert.deepEqual(seq, ['vengeance', 'vengeance', 'fleet']);
      assert.equal(s2.turn, me);
      assert.equal(b.fleetRuns, 1);
    }
  });
});

test('Stand down after Fleet\'s run is told to its holder only; standing down the Fallen Officer’s Sword chain stays public', () => {
  both([['major', 7, 0, ['fleet', 'fleet']], ['major', 6, 7], ['banner', 7, 3]], [['banner', 0, 3], ['major', 0, 7]], null, (s, me, them, P, E, d) => {
    turnTo(s, me);
    const p = byId(s, P + '0');
    moveTo(s, p.id, p.r - 3 * d, 0);
    const ev = Engine.useAction(s, me, 'standDown', null);
    assert.ok(ev && s.turn === them);
    assert.equal(Engine.firedFor(ev, me).filter(e => e.rule === 'standDown').length, 1, 'the holder is told');
    assert.equal(Engine.firedFor(ev, them).filter(e => e.rule === 'standDown').length, 0, 'the other side sees the turn pass, nothing more');
  });
  const s = hand([['captain', 4, 0], ['major', 5, 0], ['banner', 7, 7]], [['warlord', 3, 0], ['banner', 0, 7], ['major', 0, 3]], { player: { vengeance: 3 } });
  turnTo(s, 'enemy'); moveTo(s, 'e0', 4, 0);
  moveTo(s, 'p1', 6, 0); moveTo(s, 'p1', 6, 1);
  const ev = Engine.useAction(s, 'player', 'standDown', null);
  assert.ok(ev);
  assert.equal(Engine.firedFor(ev, 'enemy').filter(e => e.rule === 'standDown').length, 1, 'a public chain\'s refusal is public');
});

test('Ironclad answers an equal rank\'s Giant-killer strike: it ties unless the strike is above its copies', () => {
  const o = (aq, dq) => ({ attMods: Engine.MOD_DEFAULTS, defMods: Engine.MOD_DEFAULTS, attQuirks: aq, defQuirks: dq });
  const n = (q, k) => Array(k).fill(q);
  assert.equal(Engine.outcome('major', 'major', o(n('slayer', 4), n('iron', 4))), 'both', 'Ironclad x4 holds against Giant-killer x4 at equal rank');
  assert.equal(Engine.outcome('major', 'major', o(n('slayer', 5), n('iron', 4))), 'attacker', 'a strike above its copies goes through');
  assert.equal(Engine.outcome('major', 'major', o(n('slayer', 4), [])), 'attacker', 'without Ironclad, Giant-killer x4 takes an equal 4');
  assert.equal(Engine.outcome('major', 'major', o(n('slayer', 4).concat(['steady']), n('iron', 4))), 'attacker', 'the tie is settled by tie rules (Steady)');
  assert.equal(Engine.outcome('sapper', 'major', o(n('slayer', 4), n('iron', 4))), 'defender', 'a lower rank, as before');
  assert.equal(Engine.outcome('major', 'major', o([], n('iron', 4))), 'both', 'a plain equal rank ties, as before');
});

test('the fight screen calls no tip() (the coach is gone): the deploy and battle action buttons render', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'js', 'ui.js'), 'utf8');
  const defined = /function\s+tip\s*\(|(?:const|let|var)\s+tip\s*=/.test(src);
  assert.ok(defined || !/(^|[^\w.$'"-])tip\(/m.test(src), 'ui.js calls tip(), which nothing defines');
});

test('the Hand Mirror x2 (or one under the Twin Glass) gives the Eyes switch: the same test as the engine\'s action', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'js', 'ui.js'), 'utf8');
  assert.match(src, /if \(Engine\.turnsEyes\(g\.mods\.player\)\) \{[\s\S]{0,200}fightAction\('eyes'/, 'the deploy switch is gated on Engine.turnsEyes');
  for (const relics of [['psalm', 'psalm'], ['psalm', 'twin_glass'], ['turned_eye']]) {
    let run = null;
    for (let seed = 1; seed < 40 && !run; seed++) {
      const r = Run.newRun({ seed, start: 'grandarmy' }); r.act = 3; r.newFloor = false;
      for (const id of relics) Run.giveRelic(r, id);
      r.map.rows[0][0].kind = 'fight'; Run.enterNode(r, r.map.rows[0][0].id); Run.lockLineup(r);
      if ((r.fight.game.eyes || []).length) run = r;
    }
    assert.ok(run, 'a Floor III fight with an Eye');
    const g = run.fight.game;
    assert.ok(Engine.turnsEyes(g.mods.player), relics.join('+'));
    assert.ok(Engine.deployAction(g, 'player', 'eyes', false), 'the switch turns them off');
    assert.equal(g.mods.player.eyesTurned, false);
  }
  const r = Run.newRun({ seed: 2, start: 'grandarmy' }); Run.giveRelic(r, 'psalm');
  assert.equal(Engine.turnsEyes({ mirror: 1 }), false, 'one Hand Mirror only shuts them');
});

test('the Witch Bottle\'s count line says a bottle cracks first under the Twin Glass, and How to play says the same', () => {
  const line = C.RELICS.witch_bottle.stack.line(2);
  assert.match(line, /two lost fights do not end the descent/);
  assert.match(line, /under the Twin Glass a bottle cracks before it breaks/);
  const src = fs.readFileSync(path.join(__dirname, '..', 'js', 'ui.js'), 'utf8');
  assert.match(src, /Witch Bottle saves breaks one bottle \(under the Twin Glass a bottle cracks first/);
  // The code it describes: one bottle under one Glass cracks on the first loss and breaks on the second.
  const run = Run.newRun({ seed: 3, start: 'grandarmy' });
  Run.giveRelic(run, 'witch_bottle'); Run.giveRelic(run, 'twin_glass');
  assert.equal(Run.relicMult(run), 2);
  assert.equal(C.effCount(run.relics, 'witch_bottle'), 2);
});
