'use strict';
/* The expeditions' starting tactics (docs/ENGINE_REWORK.md section 11, phase 2): each expedition sets out with one
 * tactic in its own theme (C.STARTS[id].tactics), the only expedition dealt more copies of it (C.TACTICS[id].party).
 * Built positions on the 6x6 skirmish board (lakes at (2,1) (3,1) (2,4) (3,4)); the player's back row is row 5, the
 * horrors' row 0. */
const test = require('node:test');
const assert = require('node:assert/strict');
const Engine = require('../js/engine.js');
const C = require('../js/content.js');
const Run = require('../js/run.js');

const KIT = { grandarmy: 'close_order', dig: 'into_gallery', burglars: 'slip_away', order: 'tide_returns', kennel: 'run_them_down',
  asylum: 'orderlies', works: 'open_throttle', watch: 'snare_flag' };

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
  Object.assign(s.mods.player, { xf_grants: 1, xf_twoActions: 1 }, mods || {});
  Engine.fillUses(s);
  return s;
}
const go = (s, id, r, c) => Engine.applyMove(s, { pieceId: id, r, c });
const fired = (ev, rule) => (ev.fired || []).filter(e => e.rule === rule);
const armed = s => (s.extra.player && s.extra.player.armed) ? s.extra.player : null;
const queue = s => ((s.memo.player && s.memo.player.xQueue) || {}).list || [];
const given = (s, src) => (armed(s) && armed(s).src === src ? 1 : 0) + queue(s).filter(x => x.src === src).length;

test('every expedition sets out with its own tactic, dealt again only to it; an older save is given it once', () => {
  for (const [start, id] of Object.entries(KIT)) {
    const T = C.TACTICS[id];
    assert.ok(T, id);
    assert.deepEqual(C.STARTS[start].tactics, [id], start);
    if (id !== 'snare_flag') {
      assert.equal(T.party, start, id + ' is its expedition’s own');
      assert.equal(T.rarity, 'common');
      assert.ok(T.combo && T.action && T.tactic, id);
      assert.equal(Engine.COMBO_TACTICS[id], T.flag, id);
      assert.equal(Engine.GRANT_SOURCES[T.flag].origin, 'tactic', id);
      assert.ok(C.FIRED[T.flag], id + ' has a report line');
      assert.ok(/^[\x20-\x7e’]+$/.test(T.stack.line(3)) && T.stack.line(3).indexOf('x3') >= 0, id);
      assert.ok(/^When /.test(T.text) && /: /.test(T.text), id + ': a prerequisite, then the action');
      assert.ok(/ gets a (maneuver|tactical action)\.$| go again\. Once a fight\.$/.test(T.text), id + ': the glossary’s words');
    }
    const run = Run.newRun({ seed: 3, start });
    assert.deepEqual(run.tactics, [id], start);
    assert.equal(Run.effects(run).mods[T.flag], 1, start + ': its rule is on in a fight');
    // Dealt again to its own expedition, never to another.
    for (const other of Object.keys(KIT)) {
      if (id === 'snare_flag') continue;
      const r = other === start ? run : Run.newRun({ seed: 3, start: other });
      assert.equal(Run.tacticOpen(r, T), other === start, `${id} for ${other}`);
    }
    // A save made before the starting tactics gains it once; a save that has it keeps one.
    const old = JSON.parse(JSON.stringify(run));
    delete old.startKit; old.tactics = [];
    const back = Run.sanitize(old);
    assert.deepEqual(back.tactics, [id]);
    assert.deepEqual(Run.sanitize(JSON.parse(JSON.stringify(back))).tactics, [id]);
  }
  // A variant shares its expedition's tactic (C.startOf lays the variant over it).
  for (const start of Object.keys(KIT)) if (C.STARTS[start].variant) assert.deepEqual(C.startOf(start, true).tactics, [KIT[start]]);
  // The Works' tactic is no rule of the doctrine's name (Full steam): one word for one thing.
  assert.notEqual(C.TACTICS.open_throttle.name.toLowerCase(), 'full steam');
});

test('Close Order: a maneuver that ends beside another piece of yours gives another piece a maneuver; never its own', () => {
  const s = hand([['major', 5, 0], ['sapper', 5, 1], ['runner', 5, 3], ['banner', 5, 5]], [['warlord', 0, 5], ['banner', 0, 0]], { closeOrder: 1 });
  // The sapper steps beside the runner: Close Order.
  const ev = go(s, 'p1', 5, 2);
  assert.equal(fired(ev, 'closeOrder').length, 1);
  assert.equal(armed(s).src, 'closeOrder');
  assert.ok(armed(s).noAttack, 'a maneuver');
  // The major takes it, beside the sapper: no Close Order from its own maneuver.
  const ev2 = go(s, 'p0', 5, 1);
  assert.equal(fired(ev2, 'closeOrder').length, 0);
  // Alone, no; an attack, no.
  const t = hand([['major', 5, 0], ['runner', 5, 3], ['banner', 3, 5]], [['warlord', 0, 5], ['banner', 0, 0]], { closeOrder: 1 });
  assert.equal(fired(go(t, 'p0', 4, 0), 'closeOrder').length, 0);
  const u = hand([['colonel', 4, 2], ['runner', 4, 3], ['banner', 5, 5]], [['sapper', 3, 2], ['banner', 0, 0]], { closeOrder: 1 });
  assert.equal(fired(go(u, 'p0', 3, 2), 'closeOrder').length, 0, 'an attack is no maneuver');
  // Two copies: two maneuvers.
  const w = hand([['major', 5, 0], ['sapper', 5, 1], ['runner', 5, 3], ['banner', 5, 5]], [['warlord', 0, 5], ['banner', 0, 0]], { closeOrder: 2 });
  go(w, 'p1', 5, 2);
  assert.equal(given(w, 'closeOrder'), 2);
});

test('Into the Gallery: a piece that comes out of a tunnel gets a tactical action, after the move; never from its own', () => {
  const s = hand([['sapper', 2, 0], ['runner', 5, 3], ['banner', 5, 5]], [['warlord', 0, 5], ['banner', 0, 0]], { tunnel: true, intoGallery: 1 });
  const ev = go(s, 'p0', 2, 2);
  assert.ok(ev.tunnel, 'the sapper went under the water');
  assert.equal(fired(ev, 'intoGallery').length, 1);
  assert.equal(armed(s).src, 'intoGallery');
  assert.deepEqual(armed(s).lock, { only: 'p0' });
  assert.equal(s.memo.player.cb_galleryOut, undefined, 'the note is cleared');
  // The horrors' view never holds it (owner-only: a burrow's way is yours).
  assert.equal(Engine.viewFor(s, 'enemy').memo.player.cb_galleryOut, undefined);
  // Back under the water under its own action: no second.
  const ev2 = go(s, 'p0', 2, 0);
  assert.ok(ev2.tunnel);
  assert.equal(fired(ev2, 'intoGallery').length, 0);
  // An attack made through a tunnel that wins comes out too.
  const t = hand([['colonel', 2, 0], ['banner', 5, 5]], [['runner', 2, 2], ['banner', 0, 0]], { tunnel: true, intoGallery: 1 });
  const ev3 = go(t, 'p0', 2, 2);
  assert.equal(ev3.attack.result, 'attacker');
  assert.equal(fired(ev3, 'intoGallery').length, 1);
});

test('Slip Away: a piece that destroys a horror by attacking from behind gets a tactical action', () => {
  const s = hand([['sapper', 1, 2], ['banner', 5, 5]], [['major', 2, 2], ['runner', 0, 3], ['banner', 0, 0]], { backstab: true, slipAway: 1 });
  const ev = go(s, 'p0', 2, 2);
  assert.equal(ev.attack.result, 'attacker', 'a 3 from behind fights as a 5');
  assert.equal(fired(ev, 'slipAway').length, 1);
  assert.equal(armed(s).src, 'slipAway');
  assert.deepEqual(armed(s).lock, { only: 'p0' });
  assert.ok(!armed(s).noAttack, 'a tactical action: it may strike again');
  // From the front, no.
  const t = hand([['colonel', 3, 2], ['banner', 5, 5]], [['runner', 2, 2], ['banner', 0, 0]], { backstab: true, slipAway: 1 });
  assert.equal(fired(go(t, 'p0', 2, 2), 'slipAway').length, 0);
});

test('The Tide Returns: a piece that stands up again gets a tactical action, after the action that raised it or first thing on your turn', () => {
  const s = hand([['major', 4, 2, { alive: false, r: -1, c: -1 }], ['runner', 5, 3], ['banner', 5, 5]], [['warlord', 0, 5], ['banner', 0, 0]], { raise: 1, tideReturns: 1 });
  const ev = Engine.useAction(s, 'player', 'raise', 'p0');
  assert.ok(ev, 'the Raise');
  const p = Engine.byId(s, 'p0');
  assert.ok(p.alive && p.r >= 0, 'it stands');
  assert.equal(fired(ev, 'tideReturns').length, 1);
  assert.equal(armed(s).src, 'tideReturns');
  assert.deepEqual(armed(s).lock, { only: 'p0' });
  assert.ok(!armed(s).noAttack, 'a tactical action');
  assert.equal(s.memo.player.cb_tideDue, undefined);
  // Risen on the horrors' turn: the maneuver comes first thing on yours.
  const t = hand([['major', 4, 2, { alive: false, r: -1, c: -1 }], ['runner', 5, 3], ['banner', 5, 5]], [['warlord', 0, 5], ['banner', 0, 0]], { tideReturns: 1 });
  t.turn = 'enemy';
  Engine.raiseOne(t, 'player', 'p0');
  assert.deepEqual(t.memo.player.cb_tideDue, ['p0']);
  const their = go(t, 'e0', 1, 5);
  assert.equal(t.turn, 'player');
  assert.equal(fired(their, 'tideReturns').length, 1);
  assert.equal(armed(t).src, 'tideReturns');
});

test('Run Them Down: a dog that takes a maneuver gives another dog a maneuver; another piece, no', () => {
  const pack = { pack: ['warlord', 'runner', 'martyr'], runThemDown: 1 };
  const s = hand([['runner', 5, 0], ['martyr', 5, 2], ['major', 5, 3], ['banner', 5, 5]], [['warlord', 0, 5], ['banner', 0, 0]], pack);
  const ev = go(s, 'p0', 4, 0);
  assert.equal(fired(ev, 'runThemDown').length, 1);
  assert.equal(armed(s).src, 'runThemDown');
  assert.deepEqual(armed(s).lock, { among: ['p1'] }, 'the other dog');
  assert.ok(armed(s).ownerOnly, 'it says the mover is a dog');
  const t = hand([['runner', 5, 0], ['martyr', 5, 2], ['major', 5, 3], ['banner', 5, 5]], [['warlord', 0, 5], ['banner', 0, 0]], pack);
  assert.equal(fired(go(t, 'p2', 4, 3), 'runThemDown').length, 0, 'the 4 is no dog');
});

test('Orderlies: the piece that holds a horror down gets a tactical action, one a horror; a hold that was already there, none', () => {
  const s = hand([['sapper', 2, 3], ['major', 4, 2], ['banner', 5, 5]], [['runner', 2, 2], ['banner', 0, 0]], { holdDown: true, orderlies: 1 });
  assert.ok(!Engine.heldDown(s, Engine.byId(s, 'e0')));
  const ev = go(s, 'p1', 3, 2);
  assert.ok(Engine.heldDown(s, Engine.byId(s, 'e0')));
  assert.equal(fired(ev, 'orderlies').length, 1);
  assert.equal(armed(s).src, 'orderlies');
  assert.deepEqual(armed(s).lock, { only: 'p1' });
  // A third piece beside a horror already held: none.
  const t = hand([['sapper', 2, 3], ['major', 3, 2], ['colonel', 1, 1], ['banner', 5, 5]], [['runner', 2, 2], ['banner', 0, 0]], { holdDown: true, orderlies: 1 });
  assert.ok(Engine.heldDown(t, Engine.byId(t, 'e0')));
  assert.equal(fired(go(t, 'p2', 1, 2), 'orderlies').length, 0);
  // Without the Asylum's hold, nothing is held.
  const u = hand([['sapper', 2, 3], ['major', 4, 2], ['banner', 5, 5]], [['runner', 2, 2], ['banner', 0, 0]], { orderlies: 1 });
  assert.equal(fired(go(u, 'p1', 3, 2), 'orderlies').length, 0);
});

test('Open the Throttle: an engine that destroys a horror by attacking goes again, once a fight a copy', () => {
  const works = n => ({ engines: ['warlord', 'captain'], steam: true, openThrottle: n });
  const s = hand([['warlord', 3, 2, { steam: 3 }], ['runner', 5, 0], ['banner', 5, 5]], [['major', 2, 2], ['colonel', 1, 3], ['banner', 0, 0]], works(1));
  const ev = go(s, 'p0', 2, 2);
  assert.equal(ev.attack.result, 'attacker');
  const f = fired(ev, 'openThrottle');
  assert.equal(f.length, 1);
  assert.ok(f[0].data.again);
  // A second the same fight: no (once a fight).
  const p = Engine.byId(s, 'p0');
  p.steam = 3;
  s.turn = 'player'; s.extra.player = null;
  const ev2 = go(s, 'p0', 1, 2);
  assert.equal(fired(ev2, 'openThrottle').length, 0);
  // Not at full steam: yes too (since 10 Dec 2026; docs/combat-results/BALANCE.md, Tactics that rarely fire).
  const t = hand([['warlord', 3, 2, { steam: 1 }], ['banner', 5, 5]], [['major', 2, 2], ['banner', 0, 0]], works(1));
  assert.equal(fired(go(t, 'p0', 2, 2), 'openThrottle').length, 1);
  // A piece that is no engine: no.
  const u = hand([['colonel', 3, 2], ['banner', 5, 5]], [['major', 2, 2], ['banner', 0, 0]], works(1));
  const evu = go(u, 'p0', 2, 2);
  assert.equal(evu.attack.result, 'attacker');
  assert.equal(fired(evu, 'openThrottle').length, 0);
  // An engine that attacks and loses: no.
  const w = hand([['captain', 3, 2], ['banner', 5, 5]], [['warlord', 2, 2], ['banner', 0, 0]], works(1));
  assert.equal(fired(go(w, 'p0', 2, 2), 'openThrottle').length, 0);
});
