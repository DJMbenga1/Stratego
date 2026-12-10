'use strict';
/* The occult's bridges to tactics (docs/ENGINE_REWORK.md section 10, phase 6b): the duplicate rites grown (the Borrowed
 * Step names a rank, the Stolen Second keeps two tactical actions), the Echoed Order (a tactic named gives each action
 * twice this turn), the Many Names (a mutation: for your tactics that name a rank, it is every rank) and the
 * occultist's tactics. */
const test = require('node:test');
const assert = require('node:assert/strict');
const Engine = require('../js/engine.js');
const C = require('../js/content.js');

const TWO = { xf_grants: 1, xf_twoActions: 1 };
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
  Object.assign(s.mods.player, { rite: 3 }, TWO, mods || {});
  Engine.fillUses(s);
  return s;
}
const go = (s, id, r, c) => Engine.applyMove(s, { pieceId: id, r, c });
const armed = s => (s.extra.player && s.extra.player.armed) ? s.extra.player : null;
const pending = s => Engine.pendingGrants(s, 'player');
const bank = s => (s.memo.player && s.memo.player.bank) || [];
const riteTs = (s, id) => Engine.ACTIONS.rite.targets(Engine.viewFor(s, 'player'), 'player', id);
function read(s, t) {
  assert.ok(riteTs(s, t.id).some(x => JSON.stringify(x) === JSON.stringify(t)), t.id + ' is offered');
  const ev = Engine.useAction(s, 'player', 'rite', t);
  assert.ok(ev, t.id + ' is read');
  return ev;
}
const fired = (ev, rule) => (ev.fired || []).filter(e => e.rule === rule);
const drawFor = s => Engine.ACTIONS.drawBanked.targets(Engine.viewFor(s, 'player'), 'player');

test('the Borrowed Step: the named piece and every other of its rank on the board keep a maneuver', () => {
  const s = hand([['runner', 5, 0], ['runner', 5, 2], ['runner', 5, 4], ['major', 6, 3], ['banner', 6, 6]], [['warlord', 0, 5], ['banner', 0, 0]]);
  const ev = read(s, { id: 'borrowedStep', piece: 'p1' });
  const kept = bank(s).filter(b => b.src === 'borrowedStep');
  assert.deepEqual(kept.map(b => b.by).sort(), ['p0', 'p1', 'p2'], 'the three 2s, not the 4');
  assert.ok(kept.every(b => b.type === 'move' && b.noAttack));
  assert.equal(C.firedText(fired(ev, 'borrowedStep')[0], 'player', s), 'The Borrowed Step: 3 pieces each keep a maneuver.');
  assert.equal(C.RITES.borrowedStep.read, 4);
  assert.notEqual(C.RITES.borrowedStep.text, C.RITES.hastenedStep.text, 'no longer the Hastened Step’s rule');
});

test('the Stolen Second: three tactical actions kept (two in phase 6b, three in the occult audit), drawn one at a time', () => {
  const s = hand([['major', 5, 2], ['banner', 6, 6]], [['warlord', 0, 5], ['banner', 0, 0]]);
  read(s, { id: 'stolenSecond', piece: 'p0' });
  const kept = bank(s).filter(b => b.src === 'stolenSecond');
  assert.equal(kept.length, 1, 'one entry for the soldier');
  assert.equal(kept[0].n, 3);
  assert.notEqual(C.RITES.stolenSecond.text, C.RITES.drawnBlade.text, 'no longer the Drawn Blade’s rule');
  const t = drawFor(s).find(x => x.src === 'stolenSecond');
  assert.ok(Engine.useAction(s, 'player', 'drawBanked', t));
  assert.equal(bank(s).filter(b => b.src === 'stolenSecond')[0].n, 2, 'two left');
});

test('the Echoed Order: a tactic named gives each action it arms twice this turn; read again, once more; not next turn', () => {
  const army = () => hand([['sapper', 5, 0], ['runner', 5, 2], ['major', 5, 4], ['banner', 6, 6]], [['warlord', 0, 5], ['banner', 0, 0]], { relayBaton: 1, skirmishDrum: 1 });
  // Only the tactics the side holds are named.
  const s = army();
  assert.deepEqual(riteTs(s, 'echoedOrder').map(t => t.tactic), ['relayBaton', 'skirmishDrum']);
  const ev = read(s, { id: 'echoedOrder', tactic: 'relayBaton' });
  assert.equal(C.firedText(fired(ev, 'echoedOrder')[0], 'player', s), 'The Echoed Order: Relay gives each action twice this turn.');
  go(s, 'p0', 4, 0);
  const g = pending(s).filter(x => x.src === 'relayBaton');
  assert.equal(g.length, 2, 'the action and its echo');
  assert.equal(g.filter(x => x.armed).length, 1);
  assert.ok(g.every(x => x.type === 'maneuver'));
  // Without the rite: one.
  const bare = army();
  go(bare, 'p0', 4, 0);
  assert.equal(pending(bare).filter(x => x.src === 'relayBaton').length, 1);
  // Read twice on it: three.
  const t = army();
  read(t, { id: 'echoedOrder', tactic: 'relayBaton' });
  read(t, { id: 'echoedOrder', tactic: 'relayBaton' });
  go(t, 'p0', 4, 0);
  assert.equal(pending(t).filter(x => x.src === 'relayBaton').length, 3);
  // Another tactic named: Relay as it was.
  const o = army();
  read(o, { id: 'echoedOrder', tactic: 'skirmishDrum' });
  go(o, 'p0', 4, 0);
  assert.equal(pending(o).filter(x => x.src === 'relayBaton').length, 1);
  // Only this turn: a turn later the echo is gone.
  const n = army();
  read(n, { id: 'echoedOrder', tactic: 'relayBaton' });
  n.moves.player = (n.moves.player || 0) + 1;
  go(n, 'p0', 4, 0);
  assert.equal(pending(n).filter(x => x.src === 'relayBaton').length, 1);
  // A rite's own kept action, or a relic's, is never echoed.
  assert.equal(Engine.GRANT_HOOKS.echoes(s, 'player', { src: 'stolenSecond' }), 0);
  assert.equal(Engine.GRANT_HOOKS.echoes(s, 'player', { src: 'forcedMarch' }), 0);
  // The class and the horrors' view: the memo is the reader's.
  assert.equal(C.RITES.echoedOrder.grade, 'developed');
  assert.equal(C.RITES.echoedOrder.cls.targets, 'a tactic you hold');
  assert.equal(Engine.viewFor(s, 'enemy').memo.player.echoed, undefined);
});

test('the Many Names: for the tactics that name a rank it is every rank, setting them off and taking their actions', () => {
  const MANY = { quirks: ['manyNames'] };
  assert.ok(C.MUTATIONS.manyNames && C.MUTATIONS.manyNames.flesh);
  assert.ok(Engine.MUTATION_IDS.includes('manyNames'));
  assert.equal(Engine.ranksNamed({}, Object.assign({ type: 'runner' }, MANY), 6, 6), true, 'a 2 with the Many Names is a 6');
  assert.equal(Engine.ranksNamed({}, { type: 'runner', quirks: [] }, 6, 6), false);
  assert.equal(Engine.ranksNamed({}, Object.assign({ type: 'banner' }, MANY), 6, 6), false, 'movers only');
  // Press the Attack names the 5: a 2 with the Many Names that wins gets its tactical action.
  const s = hand([['runner', 3, 2, MANY], ['banner', 6, 6]], [['assassin', 2, 2], ['banner', 0, 0]], { cutlersWhetstone: 1 });
  const ev = go(s, 'p0', 2, 2);
  assert.equal(ev.attack.result, 'attacker');
  assert.equal(fired(ev, 'cutlersWhetstone').length, 1, 'Press the Attack fires for the 2');
  const t = hand([['runner', 3, 2], ['banner', 6, 6]], [['assassin', 2, 2], ['banner', 0, 0]], { cutlersWhetstone: 1 });
  assert.equal(fired(go(t, 'p0', 2, 2), 'cutlersWhetstone').length, 0, 'without it, nothing');
  // Skirmish Line names 1 and 2: a 5 with the Many Names is among the pieces that may take its action.
  const u = hand([['runner', 5, 0], ['colonel', 5, 3, MANY], ['major', 5, 5], ['banner', 6, 6]], [['warlord', 0, 5], ['banner', 0, 0]], { skirmishDrum: 1 });
  go(u, 'p0', 4, 0);
  assert.ok(armed(u) && armed(u).src === 'skirmishDrum');
  assert.deepEqual(armed(u).lock, { among: ['p1'] }, 'the 5 with the Many Names, not the plain 4');
});

test('Ripple in the Flesh: a piece with a mutation that moves gives another with a mutation a maneuver; it never sets itself off', () => {
  const MUT = { quirks: ['gills'] };
  assert.equal(C.TACTICS.ripple_flesh.build, 'occultist');
  assert.equal(C.TACTICS.ripple_flesh.needs, 'mutations');
  const s = hand([['runner', 5, 0, MUT], ['colonel', 5, 3, MUT], ['major', 5, 5], ['banner', 6, 6]], [['warlord', 0, 5], ['banner', 0, 0]], { rippleFlesh: 1 });
  const ev = go(s, 'p0', 4, 0);
  assert.equal(fired(ev, 'rippleFlesh').length, 1);
  const x = armed(s);
  assert.ok(x && x.src === 'rippleFlesh' && x.type === 'maneuver' && x.noAttack, 'a maneuver');
  assert.deepEqual(x.lock, { among: ['p1'] });
  assert.ok(x.ownerOnly);
  const ev2 = go(s, 'p1', 4, 3);
  assert.equal(fired(ev2, 'rippleFlesh').length, 0, 'the Ripple’s own maneuver sets off no Ripple');
  // A plain piece's move: nothing.
  const t = hand([['runner', 5, 0], ['colonel', 5, 3, MUT], ['banner', 6, 6]], [['warlord', 0, 5], ['banner', 0, 0]], { rippleFlesh: 1 });
  assert.equal(fired(go(t, 'p0', 4, 0), 'rippleFlesh').length, 0);
  assert.equal(armed(t), null);
  // The horrors' view never holds the Ripple's lock.
  const v = hand([['runner', 5, 0, MUT], ['colonel', 5, 3, MUT], ['banner', 6, 6]], [['warlord', 0, 5], ['banner', 0, 0]], { rippleFlesh: 1 });
  go(v, 'p0', 4, 0);
  const seen = Engine.viewFor(v, 'enemy');
  assert.ok(!(seen.extra.player && seen.extra.player.src === 'rippleFlesh'), 'owner-only');
});

test('The Flesh Answers: a piece with a mutation that falls leaves each other with a mutation a tactical action next turn', () => {
  const MUT = { quirks: ['gills'] };
  assert.equal(C.TACTICS.flesh_answers.build, 'occultist');
  const s = hand([['runner', 3, 2, MUT], ['colonel', 5, 0, MUT], ['major', 5, 5, MUT], ['sapper', 5, 3], ['banner', 6, 6]], [['warlord', 2, 2], ['captain', 0, 5], ['banner', 0, 0]], { fleshAnswers: 1 });
  s.turn = 'enemy';
  s.extra.enemy = null;
  const ev = go(s, 'e0', 3, 2);
  assert.equal(ev.attack.result, 'attacker', 'the 7 destroys the 2');
  assert.deepEqual(fired(ev, 'fleshAnswers').map(e => e.data.kind), ['owed', 'counter'], 'owed on their turn, given as yours begins');
  assert.equal(C.firedText(fired(ev, 'fleshAnswers')[0], 'player', s), 'The Flesh Answers: the flesh remembers: each other piece of yours with a mutation gets a tactical action first thing on your next turn.');
  assert.equal(s.turn, 'player');
  const got = pending(s).filter(x => x.src === 'fleshAnswers');
  assert.deepEqual(got.map(x => x.lock.only).sort(), ['p1', 'p2'], 'each other piece with a mutation, not the plain 3');
  assert.ok(got.every(x => x.type === 'tactical'));
  // A plain piece that falls: nothing owed.
  const t = hand([['runner', 3, 2], ['colonel', 5, 0, MUT], ['banner', 6, 6]], [['warlord', 2, 2], ['banner', 0, 0]], { fleshAnswers: 1 });
  t.turn = 'enemy';
  t.extra.enemy = null;
  assert.equal(fired(go(t, 'e0', 3, 2), 'fleshAnswers').length, 0);
  assert.equal(armed(t), null);
});
