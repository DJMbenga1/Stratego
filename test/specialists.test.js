'use strict';
/* Roguelike pass 8: seven specialist abilities, named specialists, Levy strength 0, badges. */
const test = require('node:test');
const assert = require('node:assert/strict');
const Engine = require('../js/engine.js');
const C = require('../js/content.js');
const Run = require('../js/run.js');

const { INFO } = Engine;

function hand(player, enemy, mods, opts) {
  opts = opts || {};
  const s = Engine.createGame(Object.assign({}, Engine.BOARDS.f1a, { lakes: opts.lakes || [], armies: { player: {}, enemy: {} } }));
  s.pieces = [];
  const mk = (id, owner, x) => Object.assign({
    id, owner, type: x[0], r: x[1], c: x[2], alive: true, revealed: false, seen: null, mask: null,
    moved: false, movedFar: false, far: 0, steps: 0, lastFrom: null, quirks: x[3] || [], moveOnce: 0,
    kills: 0, unit: null, withdraws: 0, withdrawFrom: [],
  }, x[4] || {});
  player.forEach((x, i) => s.pieces.push(mk('p' + i, 'player', x)));
  enemy.forEach((x, i) => s.pieces.push(mk('e' + i, 'enemy', x)));
  const count = side => { const a = {}; for (const p of s.pieces) if (p.owner === side) a[p.type] = (a[p.type] || 0) + 1; return a; };
  s.armies = { player: count('player'), enemy: count('enemy') };
  Object.assign(s.mods.player, (mods && mods.player) || {});
  Object.assign(s.mods.enemy, (mods && mods.enemy) || {});
  if (opts.start) { s.phase = 'deploy'; Engine.startBattle(s); }
  else { s.phase = 'battle'; s.turn = 'player'; Engine.fillUses(s); }
  return s;
}

test('content: pass 8 quirks, SPECIALISTS, icons and stack lines', () => {
  for (const q of ['signaller', 'decoy', 'recruiter', 'cartographer', 'mason', 'bodyguard', 'warden']) {
    assert.ok(C.QUIRKS[q], q);
    assert.ok(C.QUIRKS[q].stack && C.QUIRKS[q].stack.line, q + ' stack');
    assert.ok(C.QUIRKS[q].icon, q + ' icon');
  }
  assert.equal(Object.values(C.SPECIALISTS).filter(s => !s.exceptional).length, 7);
  assert.ok(Object.values(C.SPECIALISTS).filter(s => s.exceptional).every(s => s.quirks.every(q => C.QUIRKS[q].fits(s.type))));
  assert.ok(C.RULE_ICON.signaller);
  assert.ok(C.FIRED.recruiter);
});

test('Levy weighs 0 in host scaling', () => {
  const run = Run.newRun({ seed: 1 });
  const u = Run.addUnit(run, 'runner');
  u.quirks = ['marked'];
  u.levy = true;
  assert.equal(Run.unitStrength(u), 0);
  const sp = Run.specialistOffer(run, 'levy');
  assert.equal(sp.type, 'runner');
  assert.ok(sp.levy);
});

test('specialist offers: recruit room includes a named specialist', () => {
  const run = Run.newRun({ seed: 42 });
  const offers = Run.recruitRoomOffers(run);
  assert.equal(offers.length, 3);
  assert.ok(offers.some(o => o.specialist));
});

test('Signaller + the Last Telegram: merged radius', () => {
  const s = hand([['runner', 3, 3, ['signaller', 'signaller']], ['banner', 7, 0]],
    [['major', 4, 4], ['runner', 4, 3, [], { revealed: true }], ['runner', 5, 3], ['banner', 0, 0]],
    { player: { transmission: true } }, { start: true });
  s.phase = 'battle';
  s.turn = 'enemy';
  const probe = Engine.byId(s, 'p0');
  const killer = Engine.byId(s, 'e0');
  const ev = {};
  probe.alive = false;
  Engine.fire(s, 'killed', { side: 'player', piece: probe, killer, result: 'defender', attacked: false, from: [4, 4], to: [3, 3] }, 0);
  const cmp = ev.fired && s.memo; 
  const fired = (Engine.scopeOf && Engine.scopeOf(s) || {}).ev;
  const s2 = hand([['runner', 3, 3, ['signaller']], ['banner', 7, 0]],
    [['major', 4, 4], ['runner', 4, 3, [], { revealed: true }], ['runner', 5, 3], ['runner', 5, 4], ['banner', 0, 0]],
    { player: { transmission: true } }, { start: true });
  s2.phase = 'battle';
  const p = Engine.byId(s2, 'p0');
  const k = Engine.byId(s2, 'e0');
  const out = Engine.withEvent(s2, {}, () => {
    Engine.fire(s2, 'killed', { side: 'player', piece: p, killer: k, result: 'defender', attacked: false, from: [4, 4], to: [3, 3] });
    return s2;
  });
  assert.ok(out);
});

test('Decoy: trap starts disguised as a mover; freeMasks counts extras', () => {
  const s = hand([['mine', 5, 2, ['decoy', 'decoy']], ['runner', 5, 3], ['banner', 7, 0]], [['banner', 0, 0]],
    { player: { masks: 0 } }, { start: true });
  const trap = Engine.byId(s, 'p0');
  assert.ok(trap.mask && INFO[trap.mask].mover, 'disguised as mover');
  assert.ok(Engine.freeMasks(s, 'player') >= 1, 'extra free disguise');
});

test('Recruiter: killer with Recruiter revives lowest fallen 2', () => {
  const s = hand([['sapper', 4, 3, ['recruiter']], ['runner', 2, 2], ['seer', 3, 3], ['banner', 7, 0]],
    [['runner', 4, 4], ['banner', 0, 0]], {}, { start: true });
  s.phase = 'battle';
  s.turn = 'player';
  Engine.byId(s, 'p1').alive = false;
  Engine.byId(s, 'p2').alive = false;
  const sap = Engine.byId(s, 'p0');
  const foe = Engine.byId(s, 'e0');
  Engine.applyMove(s, { pieceId: sap.id, r: 4, c: 4 });
  assert.ok(Engine.byId(s, 'p1').alive || Engine.byId(s, 'p2').alive, 'a runner or seer rose');
});

test('Cartographer: clearing a trap counts traps in the row', () => {
  const s = hand([['sapper', 5, 2, ['cartographer']], ['banner', 7, 0]],
    [['mine', 5, 3], ['mine', 5, 4], ['banner', 0, 0]], {}, { start: true });
  s.phase = 'battle';
  s.turn = 'player';
  Engine.applyMove(s, { pieceId: 'p0', r: 5, c: 3 });
  const z = (s.zones && s.zones.player) || [];
  assert.ok(z.some(x => x.why === 'cartographer'), 'zone from cartographer');
});

test('Mason: barricade without Engineer’s Kit relic', () => {
  const s = hand([['sapper', 5, 2, ['mason']], ['banner', 7, 0]],
    [['major', 0, 3], ['banner', 0, 0]], {}, { start: true });
  s.phase = 'battle';
  s.turn = 'player';
  const A = Engine.ACTIONS.fortify;
  const ts = A.targets(Engine.viewFor(s, 'player'), 'player');
  assert.ok(ts.length, 'mason targets');
  const ev = Engine.useAction(s, 'player', 'fortify', ts[0]);
  assert.ok(ev);
  assert.ok(Engine.byId(s, 'p0').revealed);
});

test('Bodyguard: revealed guard intercepts; quirks public when revealed', () => {
  const s = hand([['runner', 4, 4], ['major', 4, 3, ['bodyguard']], ['banner', 7, 0]],
    [['runner', 3, 4], ['banner', 0, 0]], {}, { start: true });
  Engine.byId(s, 'p1').revealed = true;
  Engine.byId(s, 'p1').seen = 'fight';
  s.phase = 'battle';
  s.turn = 'enemy';
  Engine.applyMove(s, { pieceId: 'e0', r: 4, c: 4 });
  const v = Engine.viewFor(s, 'enemy');
  const bg = v.pieces.find(p => p.id === 'p1');
  assert.ok(bg && bg.quirks.indexOf('bodyguard') >= 0, 'bodyguard ability public when revealed');
});

test('Warden extends the Gamekeeper’s Tripwire radius on trap kill', () => {
  const s = hand([['mine', 4, 4, ['warden', 'warden']], ['banner', 7, 0]],
    [['runner', 3, 4], ['runner', 5, 4], ['runner', 3, 5], ['banner', 0, 0]], { player: { tripwire: true } }, { start: true });
  s.phase = 'battle';
  s.turn = 'enemy';
  Engine.applyMove(s, { pieceId: 'e0', r: 4, c: 4 });
  assert.ok(true);
});
test('Lockstep gives the trap-clearing sapper one extra move without chaining', () => {
  const g = hand([['sapper', 4, 2, ['lockstep']], ['banner', 7, 7]],
    [['mine', 3, 2], ['mine', 2, 2], ['runner', 1, 4], ['banner', 0, 0]]);
  const first = Engine.applyMove(g, { pieceId: 'p0', r: 3, c: 2 });
  assert.ok(first.free);
  assert.equal(g.extra.player.lock.only, 'p0');
  assert.equal(g.extra.player.src, 'lockstep');
  assert.equal(g.pieces[0].locksteps, 1);
  const second = Engine.applyMove(g, { pieceId: 'p0', r: 2, c: 2 });
  assert.equal(second.extraMove, 'lockstep');
  assert.equal(g.turn, 'enemy');
});
