'use strict';
/* Drill (docs/ENGINE_REWORK.md section 8, phase 6): at a rest site, once a visit and free of the night, one tactic takes
 * a step (C.drillSteps). Sharpened, its maneuvers are tactical actions (Engine.bookTurns reads mods.drilled); widened,
 * each rank it names reaches one further each side (Engine.rankNamed with the tactic's key); a tactic that can take
 * neither takes a copy of itself. run.drill keeps the steps; C.relicEffects lays them on the fight's mods. */
const test = require('node:test');
const assert = require('node:assert/strict');
const Engine = require('../js/engine.js');
const C = require('../js/content.js');
const Run = require('../js/run.js');

const TWO = { xf_grants: 1, xf_twoActions: 1 };
function hand(player, enemy, mods) {
  const s = Engine.createGame('skirmish');
  s.pieces = [];
  const mk = (id, owner, [type, r, c]) => ({ id, owner, type, r, c, alive: true, revealed: true, seen: 'fight', mask: null, moved: false, movedFar: false,
    far: 0, steps: 0, lastFrom: null, quirks: [], moveOnce: 0, kills: 0, unit: null });
  player.forEach((x, i) => s.pieces.push(mk('p' + i, 'player', x)));
  enemy.forEach((x, i) => s.pieces.push(mk('e' + i, 'enemy', x)));
  s.phase = 'battle';
  s.turn = 'player';
  for (const side of ['player', 'enemy']) {
    s.armies[side] = {};
    for (const p of s.pieces.filter(q => q.owner === side)) s.armies[side][p.type] = (s.armies[side][p.type] || 0) + 1;
  }
  Object.assign(s.mods.player, mods || {});
  Engine.fillUses(s);
  return s;
}
const go = (s, id, r, c) => Engine.applyMove(s, { pieceId: id, r, c });
const armed = s => (s.extra.player && s.extra.player.armed) ? s.extra.player : null;
const camp = (start, tactics) => {
  const run = Run.newRun({ seed: 41, start: start || 'grandarmy' });
  run.tactics = (tactics || ['relay_baton']).slice();
  run.screen = 'camp';
  run.pending = { used: false };
  return run;
};

test('Drill: the steps each tactic may take, and its line', () => {
  assert.deepEqual(C.drillSteps('relay_baton'), ['sharp', 'wide']);
  assert.deepEqual(C.drillSteps('seconds_card'), ['copy'], 'a tactical action that names no rank: a copy');
  assert.deepEqual(C.drillSteps('sabre_knot'), ['wide'], 'its maneuver is half of a two-part action: only wider');
  assert.deepEqual(C.drillSteps('travelling_snare'), ['copy'], 'a trap’s step keeps its shape');
  assert.deepEqual(C.drillSteps('relay_baton', { sharp: 1 }), ['wide']);
  assert.deepEqual(C.drillSteps('relay_baton', { sharp: 1, wide: 2 }), ['wide'], '2-4 two wider is 1-6: one more to go');
  assert.deepEqual(C.drillSteps('relay_baton', { sharp: 1, wide: 3 }), ['copy'], 'every rank named, and sharp: a copy');
  assert.deepEqual(C.drillSteps('nope'), []);
  assert.equal(C.drillLine('relay_baton', null), '');
  assert.equal(C.drillLine('relay_baton', { sharp: 1, wide: 1 }), 'Drilled: its maneuvers are tactical actions; it names ranks 1 to 5.');
  assert.equal(C.drillLine('cutlers_whetstone', { wide: 2 }), 'Drilled: it names ranks 3 to 7.');
  assert.equal(C.drillLine('relay_baton', { wide: 3 }), 'Drilled: it names every rank.');
  // Every tactic has a step, and every rank it names is in DRILL_RANKS where its rule asks Engine.rankNamed.
  for (const id of Object.keys(C.TACTICS)) assert.ok(C.drillSteps(id).length, id);
  for (const id of Object.keys(C.DRILL_RANKS)) assert.ok(C.TACTICS[id], id);
});

test('Drill at a rest site: once a night, free, the night stays yours; every expedition drills', () => {
  const run = camp('grandarmy', ['relay_baton', 'seconds_card']);
  assert.equal(Run.drillWhy(run, null), null);
  assert.equal(Run.drillWhy(run, 'relay_baton', 'copy'), 'Not a step it can take.');
  assert.equal(Run.drillWhy(run, 'metronome', 'copy'), 'Not held.');
  const sanity = run.sanity;
  const t = Run.drill(run, 'relay_baton', 'sharp');
  assert.equal(t, 'Relay, drilled: its maneuvers are tactical actions.');
  assert.deepEqual(run.drill, { relay_baton: { sharp: 1, wide: 0 } });
  assert.equal(run.screen, 'camp', 'the night stays yours');
  assert.equal(run.sanity, sanity, 'free');
  assert.equal(Run.drillWhy(run, 'seconds_card', 'copy'), 'One drill a night.');
  assert.equal(Run.drill(run, 'seconds_card', 'copy'), null);
  // The next rest site: a copy for the tactic that can take no other step.
  run.pending = { used: false };
  assert.equal(Run.drill(run, 'seconds_card', 'copy'), 'Drilled: Second Blade, a copy more (x2).');
  assert.equal(Run.tacticCount(run, 'seconds_card'), 2);
  assert.equal(run.drill.seconds_card, undefined, 'a copy is a card, not a step');
  // Only at a rest site; and with no tactic, nothing to drill.
  run.screen = 'map';
  assert.equal(Run.drillWhy(run, 'relay_baton', 'wide'), 'Only at a rest site.');
  const bare = camp('asylum', []);
  assert.equal(Run.drillWhy(bare, null), 'No tactic to drill.');
  for (const start of Object.keys(C.STARTS)) {
    const r = camp(start, ['relay_baton']);
    assert.ok(Run.drill(r, 'relay_baton', 'wide'), start);
  }
});

test('Drill reaches the fight: the drilled tactic’s steps are the player’s mods, and a save keeps them', () => {
  const run = camp('grandarmy', ['relay_baton', 'common_man']);
  Run.drill(run, 'relay_baton', 'wide');
  run.pending = { used: false };
  Run.drill(run, 'common_man', 'sharp');
  const m = Run.effects(run).mods;
  assert.deepEqual(m.drilled, { relayBaton: { sharp: 0, wide: 1 }, commonMan: { sharp: 1, wide: 0 } });
  assert.equal(C.relicEffects([], null, run.flags, ['relay_baton']).mods.drilled, undefined, 'none without a drill');
  // A tactic not held carries nothing, its steps kept for the descent.
  assert.deepEqual(C.relicEffects([], null, run.flags, ['common_man'], run.drill).mods.drilled, { commonMan: { sharp: 1, wide: 0 } });
  // The save: its steps kept as numbers, a tactic no longer in the game dropped.
  const saved = JSON.parse(JSON.stringify(run));
  saved.drill.gone_tactic = { sharp: 1 };
  saved.drill.relay_baton.wide = '2';
  Run.sanitize(saved);
  assert.deepEqual(saved.drill, { relay_baton: { sharp: 0, wide: 2 }, common_man: { sharp: 1, wide: 0 } });
});

test('Drill sharpened: the tactic’s maneuvers are tactical actions, armed or kept; another tactic’s are as they were', () => {
  const army = drilled => hand([['sapper', 5, 0], ['runner', 5, 2], ['banner', 5, 5]], [['warlord', 0, 5], ['banner', 0, 0]], Object.assign({ relayBaton: 1 }, TWO, drilled ? { drilled } : {}));
  const bare = army(null);
  go(bare, 'p0', 4, 0);
  assert.equal(armed(bare).type, 'maneuver');
  const s = army({ relayBaton: { sharp: 1, wide: 0 } });
  go(s, 'p0', 4, 0);
  assert.equal(armed(s).type, 'tactical');
  assert.ok(!armed(s).noAttack, 'the piece may attack');
  const other = army({ commonMan: { sharp: 1, wide: 0 } });
  go(other, 'p0', 4, 0);
  assert.equal(armed(other).type, 'maneuver', 'another tactic drilled: Relay as it was');
  // A kept maneuver of a sharpened tactic is a kept tactical action.
  const k = hand([['assassin', 5, 0], ['banner', 5, 5]], [['warlord', 0, 5], ['banner', 0, 0]], Object.assign({ drilled: { commonMan: { sharp: 1, wide: 0 } } }, TWO));
  k.memo.player.bank = [{ src: 'commonMan', type: 'step', by: 'p0', free: true }];
  const kept = Engine.bankOf(k, 'player');
  assert.equal(kept[0].type, 'move');
  assert.ok(!kept[0].free);
});

test('Drill widened: the ranks a tactic names reach one further each side a step, that tactic only', () => {
  const m = { drilled: { relayBaton: { sharp: 0, wide: 1 } } };
  assert.ok(Engine.ranksNamed(m, 5, 2, 4, 'relayBaton'));
  assert.ok(Engine.ranksNamed(m, 1, 2, 4, 'relayBaton'));
  assert.ok(!Engine.ranksNamed(m, 6, 2, 4, 'relayBaton'));
  assert.ok(!Engine.ranksNamed(m, 5, 2, 4, 'skirmishDrum'), 'another tactic: as printed');
  assert.ok(!Engine.ranksNamed(m, 5, 2, 4), 'no key: as printed');
  assert.ok(Engine.ranksNamed(Object.assign({ brevetRibbon: 1 }, m), 6, 2, 4, 'relayBaton'), 'with the Brevet Ribbon: both');
  // On the board: a 5 that moves sets off a Relay drilled wider, not a bare one.
  for (const [drilled, want] of [[null, false], [{ relayBaton: { sharp: 0, wide: 1 } }, true]]) {
    const s = hand([['colonel', 5, 0], ['runner', 5, 2], ['banner', 5, 5]], [['warlord', 0, 5], ['banner', 0, 0]], Object.assign({ relayBaton: 1 }, TWO, drilled ? { drilled } : {}));
    go(s, 'p0', 4, 0);
    assert.equal(!!(armed(s) && armed(s).src === 'relayBaton'), want, JSON.stringify(drilled));
  }
});
