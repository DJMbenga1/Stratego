'use strict';
/* The combo cards (docs/COMBOS.md, js/combos.js): eighteen rules, each an extra action on a trigger of its own. Since
 * phase 2 of the engine rework (docs/ENGINE_REWORK.md) sixteen are tactics (C.TACTICS) and two stay relics (the Parade
 * Mace, the Butcher's Bill); `card(id)` is either record. Built positions on the 6x6 skirmish board (lakes at (2,1)
 * (3,1) (2,4) (3,4)); the player's back row is row 5. */
const test = require('node:test');
const assert = require('node:assert/strict');
const Engine = require('../js/engine.js');
const C = require('../js/content.js');
const Run = require('../js/run.js');

const COMBOS = ['relay_baton', 'skirmish_drum', 'seconds_card', 'reveille_bugle', 'regimental_fife', 'snare_flag', 'sabre_knot', 'fencing_glove',
  'widows_pistol', 'cutlers_whetstone', 'giants_tooth', 'rearguard_flask', 'metronome', 'gilded_finial', 'domino_box', 'double_struck_medal',
  'parade_mace', 'butchers_bill'];
const RELIC_COMBOS = ['parade_mace', 'butchers_bill'];
const card = id => C.RELICS[id] || C.TACTICS[id];

function hand(player, enemy, mods) {
  const s = Engine.createGame('skirmish');
  s.pieces = [];
  const mk = (id, owner, [type, r, c, extra]) => Object.assign({ id, owner, type, r, c, alive: true, revealed: true, seen: 'fight', mask: null, moved: false, movedFar: false,
    far: 0, steps: 0, lastFrom: null, quirks: [], moveOnce: 0, kills: 0, unit: null }, extra || {});
  player.forEach((x, i) => s.pieces.push(mk('p' + i, 'player', x)));
  enemy.forEach((x, i) => s.pieces.push(mk('e' + i, 'enemy', x)));
  s.phase = 'battle';
  s.turn = 'player';
  for (const side of ['player', 'enemy']) {
    s.armies[side] = {};
    for (const p of s.pieces.filter(q => q.owner === side)) s.armies[side][p.type] = (s.armies[side][p.type] || 0) + 1;
  }
  Object.assign(s.mods.player, { xf_grants: 1 }, mods || {});
  Engine.fillUses(s);
  return s;
}
const go = (s, id, r, c) => Engine.applyMove(s, { pieceId: id, r, c });
const fired = (ev, rule) => (ev.fired || []).filter(e => e.rule === rule);
const armed = s => (s.extra.player && s.extra.player.armed) ? s.extra.player : null;
const queue = s => ((s.memo.player && s.memo.player.xQueue) || {}).list || [];
const fireOn = (s, event, ctx) => {
  const ev = { fired: [], reveals: [], notes: [] };
  Engine.withEvent(s, ev, () => Engine.fire(s, event, ctx || { side: 'player' }));
  return ev;
};
// Their turn's move, and the turn coming back to the player (turnBegun fires as it does).
const theirs = (s, id, r, c) => { s.turn = 'enemy'; s.extra.enemy = null; return go(s, id, r, c); };

test('every combo card: a record of its own (a tactic, or one of the two relics), a flag in the combo group, an icon, a grant, a stack line and a mod default', () => {
  for (const id of COMBOS) {
    const relic = RELIC_COMBOS.includes(id), R = relic ? C.RELICS[id] : C.TACTICS[id];
    assert.ok(R, id);
    assert.ok(!(relic ? C.TACTICS[id] : C.RELICS[id]), id + ' is a relic or a tactic, never both');
    assert.ok(R.combo && R.action, id + ' is an action card');
    assert.equal((relic ? Engine.COMBO_RELICS : Engine.COMBO_TACTICS)[id], R.flag, id);
    assert.equal(Engine.GRANT_SOURCES[R.flag].origin, relic ? 'relic' : 'tactic', id);
    assert.equal(Engine.XFLAGS[R.flag].group, 'combo', id);
    assert.ok(Engine.GRANT_SOURCES[R.flag], id + ' grants through the registry');
    assert.equal(R.mods[R.flag], 1, id);
    // A flagged relic adds no default (test/stack.test.js): a classic game keeps its state byte for byte.
    assert.ok(!(R.flag in Engine.MOD_DEFAULTS), id);
    assert.equal(R.icon, 'r_' + id);
    assert.ok(/^[\x20-\x7e’]+$/.test(R.stack.line(3)) && R.stack.line(3).indexOf('x3') >= 0, id);
    assert.ok(!R.floorMin, id + ' comes from Floor I');
    assert.ok(['common', 'uncommon', 'rare', 'legendary'].includes(R.rarity), id);
    assert.ok(C.FIRED[R.flag], id + ' has a report line');
  }
  // Every one is a base rule, on in every descent and dealt there (Sound the Alarm needs a trap in the roster): the two
  // relics by the relic draw (legendaries, not on Floor I), the tactics by the tactic draw.
  const run = Run.newRun({ seed: 5, start: 'watch' });
  for (const id of COMBOS) if (!RELIC_COMBOS.includes(id)) assert.ok(Run.tacticOpen(run, C.TACTICS[id]), id + ' dealt on Floor I');
  for (const id of RELIC_COMBOS) assert.ok(Run.relicOpen(run, C.RELICS[id]), id);
  assert.ok(Engine.standardFlags().includes('relayBaton'));
});

test('the relic icons are drawn for every combo relic', () => {
  const src = require('fs').readFileSync(require('path').join(__dirname, '../js/art-icons.js'), 'utf8');
  for (const id of COMBOS) assert.ok(src.indexOf(`r_${id}: [`) >= 0, id);
});

test('the action relics are tactics now (docs/ENGINE_REWORK.md 9.1): the draw weighs no relic up, and the older ones come from Floor I', () => {
  // C.ACTION_WEIGHT is retired with phase 4: an action comes on a tactic card of its own.
  assert.equal(C.ACTION_WEIGHT, undefined);
  assert.equal(Engine.XFLAGS.actionDraw, undefined);
  // The older action relics that waited for Floor III come at once, as tactics (none waits but the mutated Perfect Specimen).
  for (const id of ['spearhead', 'killing_field', 'officers_guard', 'last_will', 'blood_on_bayonet', 'fourth_regiment', 'the_opening',
    'generals_whistle', 'red_catalogue', 'peoples_army', 'perfect_reading'])
    assert.ok(C.TACTICS[id] && !C.RELICS[id] && !C.TACTICS[id].floorMin, id);
  assert.equal(C.TACTICS.perfect_specimen.floorMin, 3);
  // A relic that merged went into a tactic already in the kit.
  assert.deepEqual(C.MERGED_RELICS, { empty_cartridge_box: 'last_will', funeral_procession: 'last_will', ruthless_pursuit: 'seconds_card', surveyors_compass: 'into_gallery' });
  // The few relics that still act are the exceptions: the two legendaries, the evolutions, a march you call, and the
  // relics that pay or cost sanity.
  assert.deepEqual(Object.keys(C.RELICS).filter(id => C.RELICS[id].action).sort(),
    ['black_powder', 'butchers_bill', 'forced_march', 'funeral_bell', 'gallantry_medal', 'other_voice', 'parade_mace']);
  // The funeral bell is still dealt on Floor I.
  assert.ok(Run.relicPool(Run.newRun({ seed: 11, start: 'grandarmy' })).indexOf('funeral_bell') >= 0);
});

test('the Relay Baton: a 2, 3 or 4 that moves lets another piece move, no attack, once a turn for each copy; owner-only', () => {
  const s = hand([['sapper', 5, 0], ['runner', 5, 2], ['major', 5, 3], ['colonel', 4, 4], ['banner', 5, 5]], [['warlord', 0, 5], ['banner', 0, 0]], { relayBaton: 1 });
  const ev = go(s, 'p0', 4, 0);
  assert.equal(fired(ev, 'relayBaton').length, 1);
  assert.equal(armed(s).src, 'relayBaton');
  assert.ok(armed(s).noAttack && armed(s).ownerOnly);
  assert.deepEqual(armed(s).lock, { not: ['p0'] });
  // The horrors' view never shows it, nor the tally that says a 2-4 moved.
  const v = Engine.viewFor(s, 'enemy');
  assert.equal(v.extra.player, null);
  assert.equal(v.memo.player.cb_relayBaton, undefined);
  // The relay's own move (a runner, a 2) gives nothing more: once a turn.
  go(s, 'p1', 4, 2);
  assert.equal(armed(s), null);
  // A 5 moving gives nothing.
  const t = hand([['colonel', 5, 0], ['runner', 5, 2], ['banner', 5, 5]], [['warlord', 0, 5], ['banner', 0, 0]], { relayBaton: 1 });
  assert.equal(fired(go(t, 'p0', 4, 0), 'relayBaton').length, 0);
  // Two copies: twice a turn.
  const u = hand([['sapper', 5, 0], ['runner', 5, 2], ['major', 5, 3], ['colonel', 4, 4], ['banner', 5, 5]], [['warlord', 0, 5], ['banner', 0, 0]], { relayBaton: 2 });
  go(u, 'p0', 4, 0);
  go(u, 'p1', 4, 2);
  assert.equal(armed(u) && armed(u).src, 'relayBaton', 'the second copy relays the runner too');
  go(u, 'p2', 4, 3);
  assert.equal(armed(u), null);
});

test('the Skirmishers’ Side Drum: a 1 or 2 that moves lets another 1 or 2 move or attack', () => {
  const s = hand([['runner', 5, 0], ['seer', 5, 2], ['assassin', 4, 3], ['major', 5, 3], ['banner', 5, 5]], [['runner', 3, 3], ['warlord', 0, 5], ['banner', 0, 0]], { skirmishDrum: 1 });
  go(s, 'p0', 4, 0);
  assert.equal(armed(s).src, 'skirmishDrum');
  assert.deepEqual(armed(s).lock, { among: ['p1', 'p2'] });
  assert.equal(armed(s).type, 'act');
  // The assassin attacks under it.
  const ev = go(s, 'p2', 3, 3);
  assert.ok(ev.attack);
});

test('the Duelling Second’s Card: an attack that loses lets a piece beside that horror attack it at once', () => {
  const s = hand([['runner', 4, 0], ['colonel', 2, 0], ['banner', 5, 5]], [['major', 3, 0], ['warlord', 0, 5], ['banner', 0, 0]], { secondsCard: 1 });
  const ev = go(s, 'p0', 3, 0);
  assert.equal(ev.attack.result, 'defender');
  assert.equal(fired(ev, 'secondsCard').length, 1);
  assert.equal(armed(s).targetId, 'e0');
  assert.deepEqual(armed(s).lock, { among: ['p1'] });
  const again = go(s, 'p1', 3, 0);
  assert.equal(again.attack.result, 'attacker');
});

test('the Reveille Bugle: on the first turn every mover may step one square, one after another; Z ends the march', () => {
  const s = hand([['sapper', 5, 0], ['runner', 5, 2], ['major', 5, 3], ['banner', 5, 5]], [['warlord', 0, 5], ['banner', 0, 0]], { reveilleBugle: 1 });
  const ev = fireOn(s, 'fightStart');
  assert.equal(fired(ev, 'reveilleBugle')[0].data.n, 3);
  assert.deepEqual(armed(s).lock, { among: ['p0', 'p1', 'p2'] });
  assert.ok(armed(s).oneStep && armed(s).noAttack);
  go(s, 'p0', 4, 0);
  assert.deepEqual(armed(s).lock, { among: ['p1', 'p2'] });
  go(s, 'p1', 4, 2);
  assert.deepEqual(armed(s).lock, { among: ['p2'] });
  // Decline ends it.
  assert.ok(Engine.useAction(s, 'player', 'decline', null));
  assert.equal(armed(s), null);
  s.turn = 'player';
  // Its second turn gives nothing with one copy; with two it marches again.
  s.moves.player = 1;
  assert.equal(fired(fireOn(s, 'turnBegun', { side: 'player' }), 'reveilleBugle').length, 0);
  s.mods.player.reveilleBugle = 2;
  s.movedThisTurn.player = [];
  assert.equal(fired(fireOn(s, 'turnBegun', { side: 'player' }), 'reveilleBugle').length, 1);
});

test('the Regimental Fife: the pieces that stood beside a piece that moves step after it', () => {
  const s = hand([['sapper', 5, 1], ['runner', 5, 0], ['major', 5, 2], ['colonel', 4, 4], ['banner', 5, 5]], [['warlord', 0, 5], ['banner', 0, 0]], { regimentalFife: 1 });
  const ev = go(s, 'p0', 4, 1);
  assert.equal(fired(ev, 'regimentalFife')[0].data.n, 2);
  assert.deepEqual(armed(s).lock, { among: ['p1', 'p2'] });
  go(s, 'p1', 4, 0);
  go(s, 'p2', 4, 2);
  assert.equal(armed(s), null, 'the colonel did not stand beside it');
});

test('Sound the Alarm: a trap revealed on their turn lets a piece near it attack first thing on yours', () => {
  const hidden = { revealed: false, seen: null };
  const s = hand([['mine', 4, 0, hidden], ['runner', 5, 0], ['banner', 5, 5]], [['colonel', 3, 0], ['assassin', 5, 1], ['warlord', 0, 5], ['banner', 0, 0]], { snareFlag: 1 });
  const ev = theirs(s, 'e0', 4, 0);
  assert.equal(ev.attack.result, 'defender');
  assert.equal(fired(ev, 'snareFlag')[0].data.kind, 'owed');
  assert.equal(s.turn, 'player');
  assert.equal(armed(s).src, 'snareFlag');
  assert.ok(armed(s).attackOnly);
  assert.equal(go(s, 'p1', 5, 1).attack.result, 'attacker');
  // A trap a 3 clears is revealed as it falls: the alarm sounds all the same.
  const t = hand([['mine', 4, 0, hidden], ['runner', 5, 0], ['banner', 5, 5]], [['sapper', 3, 0], ['assassin', 5, 1], ['warlord', 0, 5], ['banner', 0, 0]], { snareFlag: 1 });
  const evt = theirs(t, 'e0', 4, 0);
  assert.equal(evt.attack.result, 'attacker');
  assert.equal(fired(evt, 'snareFlag')[0].data.kind, 'owed');
  assert.equal(armed(t).src, 'snareFlag');
  // A trap already revealed sounds no more, even as it destroys a horror (until 10 Dec 2026 a kill was the prerequisite).
  const u = hand([['mine', 4, 0], ['runner', 5, 0], ['banner', 5, 5]], [['colonel', 3, 0], ['assassin', 5, 1], ['warlord', 0, 5], ['banner', 0, 0]], { snareFlag: 1 });
  const evu = theirs(u, 'e0', 4, 0);
  assert.equal(evu.attack.result, 'defender');
  assert.equal(fired(evu, 'snareFlag').length, 0);
});

test('Sound the Alarm: a trap revealed on your turn gives its action at once; never one known at the start', () => {
  const hidden = { revealed: false, seen: null };
  const s = hand([['mine', 4, 0, hidden], ['runner', 5, 0], ['captain', 1, 1], ['banner', 5, 5]], [['assassin', 5, 1], ['warlord', 0, 5], ['banner', 0, 0]], { snareFlag: 1 });
  Engine.withEvent(s, {}, () => Engine.reveal(s, Engine.byId(s, 'p0'), 'rule'));
  assert.ok(Engine.byId(s, 'p0').revealed);
  assert.equal(armed(s).src, 'snareFlag');
  assert.deepEqual(armed(s).lock, { among: ['p1'] }, 'only a piece within two squares of the trap');
  // Revealed again: nothing more (a trap sounds once).
  const gid = armed(s).gid;
  Engine.withEvent(s, {}, () => Engine.reveal(s, Engine.byId(s, 'p0'), 'rule'));
  assert.equal(armed(s).gid, gid);
  assert.equal(go(s, 'p1', 5, 1).attack.result, 'attacker');
  // Known at the start: nothing.
  const t = hand([['mine', 4, 0, hidden], ['runner', 5, 0], ['banner', 5, 5]], [['assassin', 5, 1], ['warlord', 0, 5], ['banner', 0, 0]], { snareFlag: 1 });
  Engine.withEvent(t, {}, () => Engine.reveal(t, Engine.byId(t, 'p0'), 'start'));
  assert.equal(armed(t), null);
});

test('the Sabre Knot: a 6 or 7 that destroys a horror lets a lower rank move, then attack', () => {
  const s = hand([['captain', 4, 0], ['sapper', 5, 2], ['banner', 5, 5]], [['runner', 3, 0], ['assassin', 3, 2], ['warlord', 0, 5], ['banner', 0, 0]], { sabreKnot: 1 });
  go(s, 'p0', 3, 0);
  assert.equal(armed(s).src, 'sabreKnot');
  assert.equal(armed(s).type, 'advance');
  go(s, 'p1', 4, 2);
  assert.equal(armed(s).type, 'strike');
  assert.equal(go(s, 'p1', 3, 2).attack.result, 'attacker');
  // A 5's kill gives nothing.
  const t = hand([['colonel', 4, 0], ['sapper', 5, 2], ['banner', 5, 5]], [['runner', 3, 0], ['warlord', 0, 5], ['banner', 0, 0]], { sabreKnot: 1 });
  go(t, 'p0', 3, 0);
  assert.equal(armed(t), null);
});

test('the Fencing Master’s Glove: a horror that attacks your 4 or 5 and falls is answered first thing on your turn by a lower rank near it', () => {
  const s = hand([['major', 4, 0], ['runner', 5, 0], ['sapper', 5, 2], ['banner', 5, 5]], [['runner', 3, 0], ['assassin', 5, 1], ['warlord', 0, 5], ['banner', 0, 0]], { fencingGlove: 1 });
  const ev = theirs(s, 'e0', 4, 0);
  assert.equal(ev.attack.result, 'defender');
  assert.ok(fired(ev, 'fencingGlove').some(e => e.data.kind === 'owed'));
  assert.equal(armed(s).src, 'fencingGlove');
  assert.deepEqual(armed(s).lock, { among: ['p1'] }, 'the sapper stands three squares off');
  assert.equal(go(s, 'p1', 5, 1).attack.result, 'attacker');
  // A hold with nothing to attack lapses, said by nothing.
  const t = hand([['major', 4, 0], ['runner', 5, 0], ['banner', 5, 5]], [['runner', 3, 0], ['warlord', 0, 5], ['banner', 0, 0]], { fencingGlove: 1 });
  const e2 = theirs(t, 'e0', 4, 0);
  assert.ok(!fired(e2, 'fencingGlove').some(e => e.data.kind === 'counter'));
  assert.equal(armed(t), null);
});

test('the Widow’s Pocket Pistol: a horror whose attack destroys a piece of yours is attacked back first thing on your turn', () => {
  const s = hand([['runner', 4, 0], ['colonel', 4, 1], ['banner', 5, 5]], [['major', 3, 0], ['warlord', 0, 5], ['banner', 0, 0]], { widowsPistol: 1 });
  theirs(s, 'e0', 4, 0);
  assert.equal(armed(s).src, 'widowsPistol');
  assert.equal(armed(s).targetId, 'e0');
  assert.equal(go(s, 'p1', 4, 0).attack.result, 'attacker');
});

test('the Cutler’s Whetstone: a 5 that destroys a horror attacks again, and goes on while it wins', () => {
  const s = hand([['colonel', 4, 0], ['banner', 5, 5]], [['runner', 3, 0], ['assassin', 2, 0], ['seer', 1, 0], ['runner', 0, 0], ['warlord', 0, 5], ['banner', 0, 4]], { cutlersWhetstone: 1 });
  go(s, 'p0', 3, 0);
  assert.deepEqual(armed(s).lock, { only: 'p0' });
  go(s, 'p0', 2, 0);
  assert.equal(armed(s).src, 'cutlersWhetstone');
  const ev = go(s, 'p0', 1, 0);
  assert.equal(fired(ev, 'cutlersWhetstone')[0].data.kind, 'again');
  assert.equal(s.pieces.filter(p => p.owner === 'enemy' && !p.alive).length, 3);
});

test('the Giant’s Tooth: a kill above your piece’s rank lets every other mover step', () => {
  const s = hand([['assassin', 4, 0], ['runner', 5, 2], ['major', 5, 3], ['banner', 5, 5]], [['warlord', 3, 0], ['captain', 0, 5], ['banner', 0, 0]], { giantsTooth: 1 });
  const ev = go(s, 'p0', 3, 0);
  assert.equal(fired(ev, 'giantsTooth')[0].data.n, 2);
  go(s, 'p1', 4, 2);
  assert.deepEqual(armed(s).lock, { among: ['p2'] });
});

test('the Rearguard’s Flask: with six movers or fewer, each turn begins with a move or attack for each copy', () => {
  const s = hand([['runner', 4, 0], ['colonel', 4, 2], ['banner', 5, 5]], [['major', 0, 2], ['warlord', 0, 5], ['banner', 0, 0]], { rearguardFlask: 2 });
  const ev = fireOn(s, 'fightStart');
  assert.equal(fired(ev, 'rearguardFlask')[0].data.n, 2);
  assert.equal(armed(s).src, 'rearguardFlask');
  assert.equal(queue(s).length, 1);
  // Seven movers: nothing.
  const big = hand(['runner', 'runner', 'seer', 'sapper', 'major', 'colonel', 'captain'].map((t, i) => [t, 5, i % 6, {}]).map((x, i) => i === 6 ? [x[0], 4, 0] : x)
    .concat([['banner', 4, 5]]), [['warlord', 0, 5], ['banner', 0, 0]], { rearguardFlask: 1 });
  assert.equal(fired(fireOn(big, 'fightStart'), 'rearguardFlask').length, 0);
});

test('the Bandmaster’s Metronome: the second attack of a turn lets another piece move or attack', () => {
  const s = hand([['colonel', 4, 0], ['major', 4, 3], ['sapper', 5, 5], ['banner', 5, 4]], [['runner', 3, 0], ['runner', 3, 3], ['warlord', 0, 5], ['banner', 0, 0]], { metronome: 1, butchersBill: 1 });
  const a = go(s, 'p0', 3, 0);
  assert.equal(fired(a, 'metronome').length, 0, 'the first beat is only counted');
  const b = go(s, 'p1', 3, 3);
  assert.equal(fired(b, 'metronome')[0].data.beats, 2);
  assert.ok(armed(s));
});

test('the Gilded Finial: your 7’s kill lets every piece within two squares move or attack, one after another', () => {
  const s = hand([['warlord', 4, 0], ['runner', 5, 0], ['sapper', 5, 1], ['major', 5, 4], ['banner', 5, 5]], [['runner', 3, 0], ['captain', 0, 5], ['banner', 0, 0]], { gildedFinial: 1 });
  const ev = go(s, 'p0', 3, 0);
  // From (3,0): the runner at (5,0) is two squares off, the sapper three, the major far.
  assert.equal(fired(ev, 'gildedFinial')[0].data.n, 1);
  assert.deepEqual(armed(s).lock, { among: ['p1'] });
});

test('the Domino Box: each kill lets the next rank down move or attack, and the row goes on falling', () => {
  const s = hand([['warlord', 4, 0], ['captain', 5, 2], ['colonel', 5, 3], ['major', 5, 4], ['banner', 5, 5]],
    [['runner', 3, 0], ['runner', 4, 2], ['runner', 4, 3], ['captain', 0, 5], ['banner', 0, 0]], { dominoBox: 1 });
  go(s, 'p0', 3, 0);
  assert.deepEqual(armed(s).lock, { among: ['p1'] });
  go(s, 'p1', 4, 2);
  assert.deepEqual(armed(s).lock, { among: ['p2'] });
  const ev = go(s, 'p2', 4, 3);
  assert.equal(fired(ev, 'dominoBox')[0].data.rank, 4);
  assert.deepEqual(armed(s).lock, { among: ['p3'] });
});

test('the Double-Struck Medal: the first extra move each turn is followed by another', () => {
  const s = hand([['sapper', 5, 0], ['runner', 5, 2], ['major', 5, 3], ['banner', 5, 5]], [['warlord', 0, 5], ['banner', 0, 0]], { relayBaton: 1, doubleStruck: 1 });
  go(s, 'p0', 4, 0);
  assert.equal(armed(s).src, 'relayBaton');
  go(s, 'p1', 4, 2);
  assert.equal(armed(s).src, 'doubleStruck');
  go(s, 'p2', 4, 3);
  assert.equal(armed(s), null, 'its own move is not echoed, and once a turn');
});

test('the Parade Mace: every move is followed by another until every piece has moved', () => {
  const s = hand([['sapper', 5, 0], ['runner', 5, 2], ['major', 5, 3], ['colonel', 4, 4], ['banner', 5, 5]], [['warlord', 0, 5], ['banner', 0, 0]], { paradeMace: 1 });
  go(s, 'p0', 4, 0);
  go(s, 'p1', 4, 2);
  go(s, 'p2', 4, 3);
  assert.equal(armed(s).src, 'paradeMace');
  assert.ok(armed(s).noAttack, 'one copy: moves, no attack');
  go(s, 'p3', 4, 5);
  assert.equal(armed(s), null);
  assert.equal(s.turn, 'enemy');
  // Two copies: moves or attacks.
  const t = hand([['sapper', 5, 0], ['runner', 5, 2], ['banner', 5, 5]], [['warlord', 0, 5], ['banner', 0, 0]], { paradeMace: 2 });
  go(t, 'p0', 4, 0);
  assert.equal(armed(t).type, 'act');
});

test('the Butcher’s Bill: every kill lets another piece move or attack, a copy each, and its kills count too', () => {
  const s = hand([['sapper', 4, 0], ['major', 4, 3], ['runner', 5, 4], ['banner', 5, 5]], [['runner', 3, 0], ['runner', 3, 3], ['warlord', 0, 5], ['banner', 0, 0]], { butchersBill: 2 });
  const ev = go(s, 'p0', 3, 0);
  assert.equal(fired(ev, 'butchersBill')[0].data.n, 2);
  assert.equal(armed(s).src, 'butchersBill');
  assert.equal(queue(s).length, 1);
  const two = go(s, 'p1', 3, 3);
  assert.equal(two.attack.result, 'attacker');
  assert.equal(fired(two, 'butchersBill')[0].data.n, 1, 'one piece is left that has not moved');
});

test('every combo report line is one line, and the other side reads it in their words', () => {
  const kinds = { relay: {}, drum: {}, second: {}, reveille: { n: 3 }, fife: { n: 1 }, giant: { n: 2 }, finial: { n: 4 }, march: {}, owed: {}, counter: { n: 1 },
    sabre: {}, whet: {}, again: {}, rearguard: { n: 2 }, tick: { beats: 2, n: 1 }, domino: { rank: 5 }, falls: { rank: 4 }, echo: {}, parade: {}, bill: { n: 3 }, followUp: {} };
  for (const id of COMBOS) {
    const R = card(id);
    for (const [kind, data] of Object.entries(kinds)) {
      const e = { rule: R.flag, side: 'player', ids: [], data: Object.assign({ kind }, data) };
      const mine = C.FIRED[R.flag](e, 'player'), them = C.FIRED[R.flag](e, 'enemy');
      assert.ok(mine.startsWith(R.name), mine);
      assert.ok(mine.length <= 120, mine);
      assert.ok(!/\byour\b|Z declines|Z ends/.test(them), them);
    }
  }
});

test('a retired relic held in a save is paid back at its price', () => {
  for (const id of ['letters_of_credit', 'spare_wick', 'counterseal', 'narrow_defeat']) {
    assert.equal(C.RELICS[id], undefined, id);
    assert.ok(C.RETIRED_RELICS[id] && C.RETIRED_RELICS[id].price > 0, id);
  }
  const run = Run.newRun({ seed: 2, start: 'grandarmy' });
  const before = run.silver;
  run.relics.push('letters_of_credit', 'spare_wick');
  const back = Run.sanitize(JSON.parse(JSON.stringify(run)));
  assert.equal(back.silver, before + C.RETIRED_RELICS.letters_of_credit.price + C.RETIRED_RELICS.spare_wick.price);
  assert.ok(back.relics.indexOf('letters_of_credit') < 0);
});

test('the six relics the owner brought back are dealt again, and Inspector Hale’s Reward pays for every horror destroyed', () => {
  for (const id of ['notes_dissection', 'benefactor', 'gilded_blade', 'investigators_reward']) {
    assert.ok(C.RELICS[id], id);
    assert.equal(C.RETIRED_RELICS[id], undefined, id);
  }
  // Two of the six merged in the relic audit (docs/RELIC_AUDIT.md): the Coin into the Reward, the Charter into the Benefactor.
  assert.equal(C.RELIC_MERGES.all_seeing_coin, 'investigators_reward');
  assert.equal(C.RELIC_MERGES.mercenary_charter, 'benefactor');
  // The audit's rework (5c): 5 silver a horror destroyed, 10 if it was revealed before it fell, by any means.
  assert.match(C.RELICS.investigators_reward.text, /5 silver, and 10 if it was revealed/);
  for (const n of [1, 2]) {
    // A revealed horror runner destroyed by attacking: 10 silver a copy, paid when the fight is won.
    const s = hand([['colonel', 3, 2]], [['runner', 2, 2], ['banner', 0, 5]], { investigatorsReward: n });
    const ev = go(s, 'p0', 2, 2);
    assert.equal(s.memo.player.haleReward, 10 * n, n + ' copies');
    assert.deepEqual(fired(ev, 'investigatorsReward').map(e => e.data), [{ silver: 10 * n, revealed: true }]);
  }
  // A hidden horror destroyed pays 5.
  const t = hand([['colonel', 3, 2]], [['runner', 2, 2, { revealed: false, seen: null }], ['banner', 0, 5]], { investigatorsReward: 1 });
  go(t, 'p0', 2, 2);
  assert.equal(t.memo.player.haleReward, 5);
  // A horror that attacks and falls pays too (hidden as it struck: 5); a piece of yours that falls pays nothing.
  const u = hand([['colonel', 3, 2], ['assassin', 5, 5]], [['runner', 2, 2, { revealed: false, seen: null }], ['major', 5, 4], ['banner', 0, 5]], { investigatorsReward: 1 });
  u.turn = 'enemy';
  go(u, 'e0', 3, 2);
  assert.equal(u.memo.player.haleReward, 5);
  u.turn = 'enemy';
  go(u, 'e1', 5, 5);
  assert.equal(u.memo.player.haleReward, 5, 'your fall pays nothing');
  // Their book is no horror.
  const v = hand([['colonel', 1, 5]], [['banner', 0, 5]], { investigatorsReward: 1 });
  go(v, 'p0', 0, 5);
  assert.ok(!v.memo.player.haleReward);
});
