'use strict';
/* Deployment, army ownership, saved lineups and mirrored masters. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Engine = require('../js/engine.js');
const C = require('../js/content.js');
const Run = require('../js/run.js');
const { INFO } = Engine;

const movers = army => Object.entries(army).filter(([t]) => INFO[t] && INFO[t].mover).reduce((a, [, n]) => a + n, 0);
function fightRun(opts) {
  opts = opts || {};
  const run = Run.newRun({ seed: opts.seed || 7, start: opts.start || 'grandarmy', depth: opts.depth || 0 });
  run.act = opts.act || 1; run.newFloor = false;
  for (const t of opts.add || []) Run.addUnit(run, t);
  if (opts.lineup) run.lineup = opts.lineup(run);
  const kind = opts.kind || 'fight';
  if (kind === 'boss') { if (opts.boss) run.bosses[run.act] = opts.boss; run.pos = run.map.rows[2][0].id; Run.enterNode(run, run.map.rows[3][0].id); }
  else { run.map.rows[0][0].kind = kind; Run.enterNode(run, run.map.rows[0][0].id); }
  return run;
}

/* ---------- The numbers ---------- */
test('the cap: 13 pieces of any kind and the Volume, a roster with no limit; the head-count scaling is gone', () => {
  assert.equal(C.CAP, 13);
  assert.equal(C.ROSTER_CAP, undefined, 'no roster cap (no caps, 1 Dec 2026)');
  assert.equal(Run.ROSTER_CAP, undefined); assert.equal(Run.hasRoom, undefined);
  assert.equal(C.SCALE, undefined);
  assert.equal(C.OVER, undefined);
  assert.deepEqual(C.SCALE_S.fight, [0.78, 0.84, 0.94, 1.04, 1.14, 1.24]);
  assert.deepEqual(C.OVER_S.elite, [2, 3, 4, 5, 6, 7]);
  assert.equal(C.SCALE_S.boss.length, 5, 'Floor VI masters copy the lineup');
  // Each expedition fields its own number (docs/EXPEDITIONS.md), and starts within it.
  for (const [id, s] of Object.entries(C.STARTS)) assert.ok(s.units.length <= (s.cap || C.CAP), id);
});

test('strength: the table, a trap 1, the Volume 0, a tier-3 ability +1; all eight expeditions have their intended starting size', () => {
  const w = (type, quirks, trackSteps) => Run.unitStrength({ type, quirks: quirks || [], trackSteps });
  assert.equal(w('warlord'), 5); assert.equal(w('captain'), 4); assert.equal(w('colonel'), 3);
  assert.equal(w('major'), 2); assert.equal(w('sapper'), 2); assert.equal(w('runner'), 1); assert.equal(w('seer'), 1);
  assert.equal(w('assassin'), 1.5); assert.equal(w('martyr'), 1.5); assert.equal(w('mine'), C.TRAP_STRENGTH); assert.equal(w('banner'), 0);
  assert.equal(w('major', ['steady']), 2, 'a tier-1 ability weighs nothing');
  assert.equal(w('major', ['slayer']), 2 + C.STRENGTH_RARE);
  assert.equal(w('colonel', [], 1), 2, 'a track-raised 5 weighs as the 4 it was');
  assert.equal(w('captain', [], 2), 2, 'two track steps: as the 4');
  const sizes = { grandarmy: 6, dig: 7, burglars: 5, order: 7, kennel: 9, asylum: 6, works: 7, watch: 6 };
  for (const [start, size] of Object.entries(sizes)) {
    const run = Run.newRun({ seed: 1, start });
    assert.equal(run.army.length, size, start);
    assert.equal(Run.defaultFielded(run).length, size, start);
    assert.equal(Run.fieldCap(run), C.STARTS[start].cap, start);
  }
});

test('track promotions keep their old weight; a chosen promotion weighs in full', () => {
  const run = Run.newRun({ seed: 3, start: 'grandarmy' });
  const u = run.army.find(x => x.type === 'major');
  u.quirks = ['steady'];   // a 4 with no room for a rare ability from its kills (a 6 or 7 caps at two; a 4 does not)
  // A field promotion: the fight's kills reach the tenth (C.STARTS.grandarmy.run.fieldPromote).
  run.act = 1; run.newFloor = false; run.map.rows[0][0].kind = 'fight';
  Run.enterNode(run, run.map.rows[0][0].id); Run.lockLineup(run); Run.beginFight(run);
  const g = run.fight.game, p = g.pieces.find(x => x.unit === u.uid);
  p.kills = C.STARTS.grandarmy.run.fieldPromote; g.phase = 'over'; g.winner = 'player'; g.reason = 'banner';
  Run.endFight(run);
  // The base rules hold the Veterans' choice (veteranChoice): the rank waits for the player after the reward.
  assert.equal(u.type, 'major', 'no rank before the choice');
  for (let i = 0; i < 6 && run.screen === 'reward' && !run.pending.veteranChoice; i++) Run.chooseReward(run, null);
  assert.ok(run.pending && run.pending.veteranChoice, 'A Veteran’s Choice after the reward');
  const up = run.pending.options[0].choices.findIndex(c => c.promote);
  assert.ok(up >= 0 && Run.chooseReward(run, 0, up), 'promote it');
  u.quirks = [];   // whatever its kills taught it, weigh the rank alone
  assert.equal(u.type, 'colonel');
  assert.equal(u.trackSteps, 1);
  assert.equal(Run.unitStrength(u), Engine.STRENGTH.major, 'weighs as the 4 it was');
  assert.equal(u.fights, 1);
  // Train it at camp: it weighs from there up.
  Run.promote(run, u.uid);
  assert.equal(u.type, 'captain');
  assert.equal(Run.unitStrength(u), Engine.STRENGTH.colonel);
  // The Works' rank refit is a track too.
  const w = Run.newRun({ seed: 3, start: 'works' });
  w.parts = 3;
  const sap = w.army.find(x => x.type === 'sapper');
  w.screen = 'reward'; w.pending = { options: [{ kind: 'refit', what: 'rank', uid: sap.uid }] };
  Run.chooseReward(w, 0);
  assert.equal(sap.type, 'major'); assert.equal(sap.trackSteps, 1); assert.equal(Run.unitStrength(sap), Engine.STRENGTH.sapper);
});

/* ---------- The host ---------- */



test('the masters of Floors I-V bring their own army; Floor VI copies the locked lineup', () => {
  for (const id of ['curator', 'restorer', 'vigil', 'mourner', 'climber', 'mothmother']) {
    const b = C.BOSSES[id];
    const run = fightRun({ act: b.act, kind: 'boss', boss: id, add: ['captain', 'colonel', 'major', 'runner'] });
    const printed = b.army({});
    const host = Run.hostFor(run);
    assert.ok(movers(host) >= Math.min(movers(printed), Run.capacity(b.act) - 3), id);
    assert.equal(host.banner, 1);
  }
  for (const id of ['sleeper', 'mare']) {
    const run = fightRun({ act: 6, kind: 'boss', boss: id, add: ['warlord', 'warlord'] });
    const f = run.fight;
    assert.equal(f.host.copy, id);
    // Field all three 7s: the copy follows the lineup.
    const type = uid => run.army.find(u => u.uid === uid).type;
    for (const seven of f.bench.filter(uid => type(uid) === 'warlord')) assert.ok(Run.benchSwap(run, f.lineup.find(uid => type(uid) === 'runner'), seven));
    assert.equal(f.lineup.filter(uid => type(uid) === 'warlord').length, 3);
    const preview = Run.hostFor(run);
    assert.ok(Run.lockLineup(run));
    const g = run.fight.game, mine = g.armies.player, theirs = g.armies.enemy;
    assert.equal(theirs.warlord, mine.warlord, 'every 7 you field is copied');
    assert.equal(theirs.assassin || 0, mine.assassin || 0, 'exactly your assassins, no kept one');
    assert.ok(Engine.armySize(theirs) <= Run.capacity(6));
    // and its own, unless an ordeal's ease took them (docs/ORDEALS.md 2.5: the ordeals pass takes the copy's extras first).
    const ease = Run.ordealEase(run.fight.ordeals);
    if (!ease) assert.ok((theirs.captain || 0) > (mine.captain || 0), 'and its own');
    else assert.ok(Engine.armySize(theirs) >= Engine.armySize(mine), 'a copy at least');
    assert.deepEqual(theirs, preview, 'the board holds the copy shown');
  }
});

/* ---------- The lineup step ---------- */
test('the default lineup: all six at first with the trap, then the last lineup locked; recruits fill open slots before the bench', () => {
  const run = Run.newRun({ seed: 4, start: 'grandarmy' });
  assert.equal(run.army.length, 6);
  let d = Run.defaultFielded(run);
  assert.equal(d.length, 6);
  assert.ok(d.some(uid => run.army.find(u => u.uid === uid).type === 'mine'), 'the trap takes the field');
  // New pieces join the saved lineup until its field capacity is reached.
  const original = d.slice();
  run.lineup = d.slice();
  const fresh = ['captain', 'colonel', 'mine'].map(t => Run.addUnit(run, t).uid);
  d = Run.defaultFielded(run);
  assert.deepEqual(d, original.concat(fresh));
  while (run.lineup.length < Run.fieldCap(run)) Run.addUnit(run, 'runner');
  const full = run.lineup.slice();
  const reserve = Run.addUnit(run, 'runner');
  assert.deepEqual(Run.defaultFielded(run), full);
  assert.ok(!run.lineup.includes(reserve.uid));
  // A smaller lineup locked is offered at its size, and a lineup locked without a trap is kept so.
  const noTrap = run.army.filter(u => u.type !== 'mine').slice(0, 6).map(u => u.uid);
  run.lineup = noTrap.slice();
  assert.deepEqual(Run.defaultFielded(run), noTrap);
  // A lineup piece leaves: its place is filled, and the first trap goes in when the lineup holds none.
  Run.removeUnit(run, noTrap[0]);
  d = Run.defaultFielded(run);
  assert.equal(d.length, 6);
  assert.ok(d.some(uid => run.army.find(u => u.uid === uid).type === 'mine'));
  // The pass 2 case: on Floor III with the Gamekeeper’s Tripwire or without, the first fight fields the trap.
  const r3 = fightRun({ act: 3, add: ['seer', 'runner', 'martyr', 'captain'] });
  assert.ok(r3.fight.lineup.some(uid => r3.army.find(u => u.uid === uid).type === 'mine'));
});

test('bench moves: add, remove and swap only in the lineup step; a 14th piece is refused with a reason', () => {
  const run = fightRun({ act: 2, add: ['captain', ...Array(8).fill('runner')] });
  const f = run.fight;
  assert.equal(f.lineup.length, 13);
  assert.equal(f.bench.length, 2);
  const why = Run.benchAddWhy(run, f.bench[0]);
  assert.equal(why, '13 of 13: take one out first');
  assert.equal(Run.benchAdd(run, f.bench[0]), false);
  const out = f.lineup[3], inn = f.bench[0];
  assert.ok(Run.benchRemove(run, out));
  assert.equal(f.lineup.length, 12); assert.ok(f.bench.indexOf(out) >= 0);
  assert.ok(Run.benchAdd(run, inn));
  assert.ok(Run.benchSwap(run, inn, out));
  assert.ok(f.lineup.indexOf(out) >= 0 && f.bench.indexOf(inn) >= 0);
  assert.equal(Run.benchSwap(run, inn, out), false, 'only lineup out, bench in');
  // No piece that moves: refused.
  const keep = f.lineup.slice();
  for (const uid of keep) Run.benchRemove(run, uid);
  assert.equal(Run.lockWhy(run), 'Field at least one piece that moves.');
  assert.equal(Run.lockLineup(run), false);
  for (const uid of keep) Run.benchAdd(run, uid);
  assert.ok(Run.lockLineup(run));
  assert.deepEqual(run.lineup, keep);
  assert.equal(Run.benchAdd(run, f.bench[0]), false, 'after the lock nothing moves');
  assert.equal(Run.benchRemove(run, keep[0]), false);
  assert.equal(Run.benchSwap(run, keep[0], f.bench[0]), false);
  const g = run.fight.game;
  assert.equal(g.pieces.filter(p => p.owner === 'player').length, 14);
  assert.deepEqual(g.armies.enemy, Run.hostFor(run, keep), 'the board holds the host shown');
});

test('the horrors are placed before your pieces and never read them', () => {
  // Two lineups that meet the same host: the horrors stand on the same squares.
  const make = swap => {
    const run = fightRun({ act: 1, seed: 21, add: ['martyr', 'martyr'], lineup: run => run.army.slice(0, -1).map(u => u.uid) });
    const type = uid => run.army.find(u => u.uid === uid).type;
    assert.equal(type(run.fight.bench[0]), 'martyr');
    if (swap) { const r = run.fight.lineup.find(uid => type(uid) === 'martyr'); assert.ok(Run.benchSwap(run, r, run.fight.bench[0])); }
    return run;
  };
  const a = make(false), b = make(true);
  assert.deepEqual(Run.hostFor(a), Run.hostFor(b));
  Run.lockLineup(a); Run.lockLineup(b);
  const at = run => run.fight.game.pieces.filter(p => p.owner === 'enemy').map(p => p.type + p.r + ',' + p.c).sort();
  assert.deepEqual(at(a), at(b));
  // beginFight locks a lineup still open.
  const c = fightRun({ act: 1, seed: 5 });
  assert.ok(Run.beginFight(c));
  assert.equal(c.fight.game.phase, 'battle');
});

/* ---------- The roster ---------- */
test('no roster cap (1 Dec 2026): a roster of 30 takes a piece from every source', () => {
  const run = Run.newRun({ seed: 6, start: 'grandarmy' });
  while (run.army.length < 30) assert.ok(Run.addUnit(run, 'runner'));
  assert.equal(run.army.length, 30);
  assert.ok(Run.recruitUnit(run, 'seer'));
  // A reward screen takes the piece.
  run.screen = 'reward'; run.pending = { options: [{ kind: 'unit', type: 'captain', quirks: [] }] };
  assert.equal(Run.offerWhy(run, run.pending.options[0]), null);
  assert.ok(Run.chooseReward(run, 0));
  assert.equal(run.army.length, 32);
  // The trader and recruit rooms sell and take; the events that bring a piece stay open.
  run.screen = 'shop'; run.pending = { units: [{ kind: 'unit', type: 'major', quirks: [], price: 1 }], relics: [], sold: [] };
  assert.ok(Run.buy(run, 'unit', 0));
  run.screen = 'recruit'; run.pending = { offers: [{ kind: 'unit', type: 'major', quirks: [] }] };
  assert.ok(Run.recruitPick(run, 0));
  run.screen = 'event'; run.pending = { id: 'congregant', outcome: null };
  assert.equal(Run.eventOptions(run)[0].ok, true);
  assert.ok(Run.eventChoose(run, 0));
  assert.equal(run.army.length, 35);
  // An old save's stair brings what you take, whatever the roster holds (pass 5.5: no stair after a master).
  run.pending = { boss: true, options: [] }; run.screen = 'reward';
  Run.chooseReward(run, null);
  assert.equal(run.screen, 'map');
  Run.openStair(run);
  assert.ok(Run.stairPick(run, 0));
  assert.equal(run.army.length, 36);
  assert.equal(run.reinforced.length, 1);
  // The Kennel's litters whelp however many dogs the roster holds.
  const k = Run.newRun({ seed: 6, start: 'kennel' });
  while (k.army.length < 30) Run.addUnit(k, 'runner');
  k.screen = 'camp'; k.pending = {};
  assert.ok(Run.canWhelp(k));
  // The field stays capped at 13.
  run.screen = 'map'; run.pending = null; run.lineup = null;
  run.map.rows[0][0].kind = 'fight'; run.act = 1; run.newFloor = false;
  Run.enterNode(run, run.map.rows[0][0].id);
  assert.equal(run.fight.lineup.length, C.CAP);
  assert.equal(run.fight.bench.length, run.army.length - C.CAP);
  assert.ok(Run.benchAddWhy(run, run.fight.bench[0]), 'a 14th piece cannot take the field');
});

test('Dismiss: free and never forced; 5 silver for a piece that has fought, at camp, the trader or a screen that offers pieces, never the last mover, never in a fight', () => {
  const run = Run.newRun({ seed: 6, start: 'grandarmy' });
  const u = run.army.find(x => x.type === 'runner');
  assert.equal(Run.dismissWhy(run, u.uid), Run.DISMISS_WHERE);
  assert.equal(Run.dismissWhy(run, u.uid), 'Only at a rest site, at the trader, or on a screen that offers pieces.');
  for (const sc of ['reward', 'recruit', 'stair', 'camp', 'shop']) { run.screen = sc; run.pending = { options: [], offers: [], taken: [] }; assert.equal(Run.dismissWhy(run, u.uid), null, sc); }
  run.screen = 'event'; run.pending = { id: 'congregant', outcome: null };
  assert.equal(Run.dismissWhy(run, u.uid), Run.DISMISS_WHERE, 'an event never needs room');
  run.screen = 'camp'; run.pending = {};
  u.fights = 1;
  const s0 = run.silver;
  assert.ok(Run.dismiss(run, u.uid));
  assert.equal(run.silver, s0 + C.DISMISS_SILVER);
  assert.ok(!run.army.some(x => x.uid === u.uid));
  // The last piece that moves stays.
  for (const x of run.army.filter(x => INFO[x.type].mover).slice(1)) Run.removeUnit(run, x.uid);
  const last = run.army.find(x => INFO[x.type].mover);
  assert.equal(Run.dismissWhy(run, last.uid), 'Your last piece that moves stays.');
  const trap = run.army.find(x => x.type === 'mine');
  run.screen = 'shop';
  assert.ok(Run.dismiss(run, trap.uid));
  // Not in a fight.
  const f = fightRun({ act: 1 });
  assert.equal(Run.dismissWhy(f, f.army[0].uid), 'Not during a fight.');
});

test('no ability limit (1 Dec 2026): a 6 or a 7 takes a third ability and more; a piece holds five; Ironclad is still offered to 3s to 6s only', () => {
  assert.equal(C.QUIRKS.iron.fits('warlord'), false, 'Ironclad is not offered to a 7');
  assert.equal(C.QUIRKS.iron.fits('captain'), true);
  assert.equal(C.QUIRKS.iron.fits('sapper'), true);
  const run = Run.newRun({ seed: 2 });
  assert.ok(Run.rollAbility(run, 'warlord', ['steady', 'wary']), 'a 7 with two is offered a third');
  assert.ok(Run.rollAbility(run, 'captain', ['steady', 'wary', 'marked']));
  assert.equal(Run.gainWhy('captain', ['slayer', 'sense', 'wary'], 'steady'), null, 'a 6 with three takes a fourth');
  // A piece with five abilities: Teach, kills and gifts keep giving while any is left that fits.
  const u = Run.addUnit(run, 'warlord');
  u.quirks = ['steady', 'wary', 'rally', 'grudge', 'shade'];
  assert.equal(Run.teachWhy(run, u), null);
  assert.ok(Run.teach(run, u.uid, 'sense'));
  assert.equal(u.quirks.length, 6);
  assert.ok(Run.giveQuirk(run, u), 'an event or a master still gives an ability');
  assert.equal(u.quirks.length, 7);
  // Stacking (docs/STACKING.md 4.3): one it holds may be learned again; only a copy past its max is refused.
  assert.equal(Run.gainWhy('warlord', u.quirks, 'steady'), null, 'one it has may be learned again');
  assert.equal(Run.gainWhy('major', Array(6).fill('quick'), 'quick'), 'Light-footed can carry it no further.');
  // Light-footed and Fleet: the engine runs both, so a piece may hold both; Light-footed is never offered to a Fleet piece.
  assert.equal(Run.gainWhy('major', ['fleet'], 'quick'), null);
  assert.equal(Run.gainWhy('major', ['quick'], 'fleet'), null);
  for (let i = 0; i < 60; i++) assert.notEqual(Run.rollAbility(run, 'major', ['fleet'], 1, 1), 'quick');
  // Strength: a tier-3 ability still adds to the scaling, however many it holds.
  assert.equal(Run.unitStrength({ type: 'major', quirks: ['slayer', 'shade', 'iron', 'steady', 'wary'] }), 2 + 3 * C.STRENGTH_RARE);
});

/* ---------- No horror limit (1 Dec 2026) ---------- */


/* ---------- Saves ---------- */
test('saves: the lineup step and its host survive a reload; a version 4 save is carried over; older ones are turned away', () => {
  const run = fightRun({ act: 3, add: ['captain', 'colonel'], lineup: run => run.army.slice(0, -1).map(u => u.uid) });
  assert.ok(Run.benchSwap(run, run.fight.lineup[0], run.fight.bench[0]));
  const shown = Run.hostFor(run);
  const back = Run.sanitize(JSON.parse(JSON.stringify(run)));
  assert.equal(back.version, Run.VERSION);
  assert.ok(Run.inLineup(back));
  assert.deepEqual(Run.hostFor(back), shown, 'a reload shows the same preview');
  assert.ok(Run.lockLineup(back));
  assert.deepEqual(back.fight.game.armies.enemy, shown);
  assert.ok(Run.canResume(back));
  // Unknown uids leave the lineup; a broken host sends the fight back to the map.
  const bad = JSON.parse(JSON.stringify(run));
  bad.fight.lineup.push('u999'); bad.lineup = ['u999', bad.army[0].uid];
  Run.sanitize(bad);
  assert.ok(bad.fight.lineup.indexOf('u999') < 0); assert.deepEqual(bad.lineup, [bad.army[0].uid]);
  const broken = JSON.parse(JSON.stringify(run));
  broken.fight.host = { kind: 'nonsense' };
  Run.sanitize(broken);
  assert.equal(broken.fight, null); assert.equal(broken.screen, 'map');
  // A version 4 save in the middle of a fight: the lineup is read off the board.
  const old = fightRun({ act: 2 });
  Run.lockLineup(old);
  const v4 = JSON.parse(JSON.stringify(old));
  v4.version = 4; delete v4.lineup;
  for (const u of v4.army) { delete u.fights; delete u.trackSteps; }
  v4.army[0].kills = 2;
  assert.ok(Run.canResume(v4));
  Run.sanitize(v4);
  assert.equal(v4.version, Run.VERSION);
  assert.equal(v4.lineup.length, 6);
  assert.equal(v4.army[0].fights, 1); assert.equal(v4.army[1].fights, 0); assert.equal(v4.army[0].trackSteps, 0);
  // Version 3 and before: not resumed, and the title says why.
  const v3 = Object.assign({}, v4, { version: 3 });
  assert.equal(Run.canResume(v3), false);
  assert.match(Run.OLD_SAVE, /older version/);
});

/* ---------- Nothing hidden is shown ---------- */
test('the hidden weights never reach the view or the interface, only the host they build', () => {
  const run = fightRun({ act: 2, add: ['captain'] });
  Run.lockLineup(run);
  const g = run.fight.game;
  for (const side of ['player', 'enemy']) {
    const v = JSON.stringify(Engine.viewFor(g, side));
    for (const word of ['host', 'lineup', 'trackSteps', 'budget', 'reserve']) assert.ok(v.indexOf('"' + word + '"') < 0, `${side} view: ${word}`);
  }
  assert.equal(g.host, undefined, 'the game holds no build list');
  // The interface asks the run for the host only: it never names a weight, the budget or the build.
  const ui = fs.readFileSync(path.join(__dirname, '..', 'js', 'ui.js'), 'utf8');
  for (const name of ['unitStrength', 'hostList', 'shrinkSteps', 'STRENGTH', 'SCALE_S', 'OVER_S', 'TRAP_STRENGTH', 'STRENGTH_RARE', 'DEPTH_S', '.host.', 'trackSteps'])
    assert.ok(ui.indexOf(name) < 0, `ui.js names ${name}`);
  // No card or rules text prints a weight: the rule lines and How-to text never carry the table's numbers by name.
  for (const t of Engine.TYPES) for (const line of C.rules('player', t)) assert.ok(!/weigh|strength \d/i.test(line), line);
});

/* ---------- A big roster (no caps, 1 Dec 2026) ---------- */
test('a roster of 40: the lineup step, every bench move, the host preview, the lock and a save stay quick and whole', () => {
  const kinds = ['runner', 'seer', 'sapper', 'major', 'colonel', 'captain', 'warlord', 'assassin', 'martyr', 'mine'];
  for (const act of [1, 4, 6]) {
    const run = Run.newRun({ seed: 11 + act, start: 'grandarmy' });
    run.act = act; run.newFloor = false;
    for (let i = 0; run.army.length < 40; i++) { const u = Run.addUnit(run, kinds[i % kinds.length]); if (i % 4 === 0) u.quirks = ['steady', 'wary', 'rally']; }
    const t0 = Date.now();
    run.map.rows[0][0].kind = act === 6 ? 'elite' : 'fight';
    Run.enterNode(run, run.map.rows[0][0].id);
    const f = run.fight;
    assert.equal(f.lineup.length, C.CAP);
    assert.equal(f.bench.length, 27);
    // Every swap of a lineup piece for a bench piece previews a host that fits.
    for (const out of f.lineup.slice(0, 4)) for (const inn of f.bench) {
      const uids = f.lineup.filter(x => x !== out).concat([inn]);
      assert.ok(Engine.armySize(Run.hostFor(run, uids)) <= Run.capacity(act));
    }
    assert.ok(Run.benchSwap(run, f.lineup[0], f.bench[f.bench.length - 1]));
    const back = Run.sanitize(JSON.parse(JSON.stringify(run)));
    assert.equal(back.army.length, 40);
    assert.ok(Run.lockLineup(run));
    assert.ok(Run.beginFight(run));
    assert.ok(Date.now() - t0 < 2000, `Floor ${act}: ${Date.now() - t0} ms`);
  }
});

test('an alternate lineup swaps reserve roles through reload with the same preset opposition', () => {
  const run = Run.newRun({ seed: 6, start: 'grandarmy' });
  Run.setupFight(run, { kind: 'fight', id: 'reserve-test' });
  const original = run.fight.lineup.slice();
  const host = Run.hostFor(run);
  const recruit = Run.addUnit(run, 'seer');
  assert.equal(Run.saveAlternate(run), null);
  assert.ok(Run.benchSwap(run, original[0], recruit.uid));
  const saved = Run.sanitize(JSON.parse(JSON.stringify(run)));
  assert.equal(Run.switchLineup(saved), null);
  assert.deepEqual(saved.fight.lineup, original);
  assert.deepEqual(Run.hostFor(saved), host);
  assert.equal(Run.switchLineup(saved), null);
  assert.ok(saved.fight.lineup.includes(recruit.uid));
  saved.alternateLineup = [];
  const current = saved.fight.lineup;
  assert.match(Run.switchLineup(saved), /piece that moves/);
  assert.equal(saved.fight.lineup, current);
});
