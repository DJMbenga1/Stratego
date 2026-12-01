'use strict';
/* The cap of 13 and fielding (docs/ROGUELIKE.md 4, pass 3): the hidden weights, the horrors' build list and its
 * prefix, the kept assassins, the masters, the lineup step, the roster cap, Dismiss, saves, and that no weight ever
 * reaches the view or the interface. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Engine = require('../js/engine.js');
const C = require('../js/content.js');
const Run = require('../js/run.js');
const { INFO } = Engine;

const movers = army => Object.entries(army).filter(([t]) => INFO[t] && INFO[t].mover).reduce((a, [, n]) => a + n, 0);
const weight = army => Object.entries(army).filter(([t]) => INFO[t] && INFO[t].mover).reduce((a, [t, n]) => a + Engine.STRENGTH[t] * n, 0);
const lineupStrength = (run, uids) => uids.reduce((a, uid) => a + Run.unitStrength(run.army.find(u => u.uid === uid)), 0);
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
test('the cap: 13 pieces of any kind and the Volume, a roster of 20; the head-count scaling is gone', () => {
  assert.equal(C.CAP, 13);
  assert.equal(C.ROSTER_CAP, 20);
  assert.equal(C.SCALE, undefined);
  assert.equal(C.OVER, undefined);
  assert.deepEqual(C.SCALE_S.fight, [0.80, 0.85, 0.95, 1.0, 1.05, 1.1]);
  assert.deepEqual(C.OVER_S.elite, [2, 4, 4, 4, 4, 6]);
  assert.equal(C.SCALE_S.boss.length, 5, 'Floor VI masters copy the lineup');
  for (const [id, s] of Object.entries(C.STARTS)) assert.equal(s.units.length, 13, id);
});

test('strength: the table, a trap 1, the Volume 0, a tier-3 ability +1; starting parties weigh 25 to 27', () => {
  const w = (type, quirks, trackSteps) => Run.unitStrength({ type, quirks: quirks || [], trackSteps });
  assert.equal(w('warlord'), 5); assert.equal(w('captain'), 4); assert.equal(w('colonel'), 3);
  assert.equal(w('major'), 2); assert.equal(w('sapper'), 2); assert.equal(w('runner'), 1); assert.equal(w('seer'), 1);
  assert.equal(w('assassin'), 1.5); assert.equal(w('martyr'), 1.5); assert.equal(w('mine'), C.TRAP_STRENGTH); assert.equal(w('banner'), 0);
  assert.equal(w('major', ['steady']), 2, 'a tier-1 ability weighs nothing');
  assert.equal(w('major', ['slayer']), 2 + C.STRENGTH_RARE);
  assert.equal(w('colonel', [], 1), 2, 'a track-raised 5 weighs as the 4 it was');
  assert.equal(w('captain', [], 2), 2, 'two track steps: as the 4');
  for (const id of Object.keys(C.STARTS)) {
    const run = Run.newRun({ seed: 1, start: id });
    const S = run.army.reduce((a, u) => a + Run.unitStrength(u), 0);
    assert.ok(S >= 25 && S <= 27, `${id}: ${S}`);
  }
});

test('track promotions keep their old weight; a chosen promotion weighs in full', () => {
  const run = Run.newRun({ seed: 3, start: 'grandarmy' });
  const u = run.army.find(x => x.type === 'major');
  u.quirks = ['steady'];   // a 4 with no room for a rare ability from its kills (a 6 or 7 caps at two; a 4 does not)
  // A field promotion: the fight's kills reach the third.
  run.act = 1; run.newFloor = false; run.map.rows[0][0].kind = 'fight';
  Run.enterNode(run, run.map.rows[0][0].id); Run.lockLineup(run); Run.beginFight(run);
  const g = run.fight.game, p = g.pieces.find(x => x.unit === u.uid);
  p.kills = 3; g.phase = 'over'; g.winner = 'player'; g.reason = 'banner';
  Run.endFight(run);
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
test('the host is a prefix of one build: more strength only adds or raises a horror', () => {
  const extra = ['captain', 'colonel', 'major', 'runner', 'seer', 'martyr', 'mine', 'mine', 'sapper', 'assassin', 'captain'];
  for (const act of [1, 2, 3, 4, 5]) for (const kind of ['fight', 'elite', 'boss']) for (const seed of [2, 9]) {
    const run = fightRun({ act, kind, seed, add: extra });
    const f = run.fight;
    assert.equal(f.stage, 'lineup');
    assert.equal(f.game, null, 'no board yet');
    const list = Run.shrinkSteps(f.host).reverse();   // shortest first
    const idx = army => list.findIndex(a => JSON.stringify(Object.entries(a).sort()) === JSON.stringify(Object.entries(army).sort()));
    // Grow a lineup one piece at a time, strongest first and then weakest first: the prefix never shrinks.
    for (const order of [1, -1]) {
      const all = run.army.slice().sort((a, b) => order * (Run.unitStrength(b) - Run.unitStrength(a)));
      let last = -1, lastW = -1;
      for (let n = 1; n <= C.CAP; n++) {
        const uids = all.slice(0, n).map(u => u.uid);
        const host = Run.hostFor(run, uids);
        const core = Object.assign({}, host);
        // The kept assassins sit outside the prefix: take them off to find it.
        let i = idx(core);
        while (i < 0 && core.assassin > 0) { core.assassin--; if (!core.assassin) delete core.assassin; i = idx(core); }
        assert.ok(i >= 0, `act ${act} ${kind}: the host is a prefix of the build`);
        assert.ok(i >= last, `act ${act} ${kind} n=${n}: one more piece never removes a step`);
        assert.ok(weight(core) >= lastW);
        last = i; lastW = weight(core);
        assert.ok(Engine.armySize(host) <= Run.capacity(act), 'fits the 16 squares');
        assert.ok((host.warlord || 0) <= 2, 'at most two 7s');
        // Within the budget, unless at the floor's minimum.
        const S = lineupStrength(run, uids), d = run.depth >= 1 ? C.DEPTH_S : 0;
        const H = Math.min(Math.round(S * C.SCALE_S[f.host.kind][act - 1]) + d, S + C.OVER_S[f.host.kind][act - 1] + d) - C.EMPTY_S * (C.CAP - n);
        // (A kept assassin may match a step that adds one: allow for those the lineup's 7s keep.)
        const kept = uids.filter(uid => run.army.find(u => u.uid === uid).type === 'warlord').length;
        assert.ok(i === 0 || weight(core) <= H + 1.5 * (kept >= 3 ? 2 : kept ? 1 : 0), `act ${act} ${kind}: ${weight(core)} within ${H}`);
      }
    }
  }
});

test('a place left empty lowers the host (C.EMPTY_S): nine officers meet less than the same nine and four runners', () => {
  assert.equal(C.EMPTY_S, 1);
  const run = fightRun({ act: 2, kind: 'elite', add: ['captain', 'captain', 'colonel', 'colonel', 'runner', 'runner'] });
  const byWeight = run.army.slice().sort((a, b) => Run.unitStrength(b) - Run.unitStrength(a));
  const nine = byWeight.filter(u => u.type !== 'runner').slice(0, 9).map(u => u.uid);
  const runners = run.army.filter(u => u.type === 'runner').slice(0, 4).map(u => u.uid);
  const small = Run.hostFor(run, nine), full = Run.hostFor(run, nine.concat(runners));
  assert.ok(weight(full) >= weight(small) + 1, `${weight(full)} vs ${weight(small)}`);
});

test('a swarm meets fewer horrors than an officer lineup; toggling never re-rolls', () => {
  const run = fightRun({ act: 2, add: ['captain', 'captain', 'colonel', 'colonel', 'major', 'runner', 'runner', 'seer'] });
  const cheap = run.army.filter(u => ['runner', 'seer', 'martyr', 'assassin', 'sapper', 'mine'].indexOf(u.type) >= 0).map(u => u.uid);
  const officers = run.army.slice().sort((a, b) => Run.unitStrength(b) - Run.unitStrength(a)).slice(0, 13).map(u => u.uid);
  const a = Run.hostFor(run, cheap), b = Run.hostFor(run, officers);
  assert.ok(weight(b) > weight(a), `${weight(b)} > ${weight(a)}`);
  assert.deepEqual(Run.hostFor(run, cheap), a, 'the same lineup always meets the same host');
  const before = run.rngState;
  Run.hostFor(run, officers); Run.hostFor(run, cheap);
  assert.equal(run.rngState, before, 'previewing a host draws nothing from the run');
});

test('a fielded 7 brings a kept assassin, three 7s two, in squares the build left free', () => {
  const run = fightRun({ act: 4, kind: 'elite', add: ['warlord', 'warlord', 'captain', 'captain', 'colonel'] });
  const f = run.fight;
  const sevens = run.army.filter(u => u.type === 'warlord').map(u => u.uid);
  assert.equal(sevens.length, 3);
  const others = run.army.filter(u => u.type !== 'warlord').map(u => u.uid);
  const none = Run.hostFor(run, others.slice(0, 12));
  const one = Run.hostFor(run, others.slice(0, 12).concat(sevens.slice(0, 1)));
  const three = Run.hostFor(run, others.slice(0, 10).concat(sevens));
  assert.ok((one.assassin || 0) >= 1);
  assert.ok((three.assassin || 0) >= 2);
  for (const h of [none, one, three]) assert.ok(Engine.armySize(h) <= Run.capacity(4));
  // The build reserved the squares: the full prefix plus the kept assassins still fits.
  const full = Run.shrinkSteps(f.host)[0];
  assert.ok(Engine.armySize(full) + Math.max(0, 2 - (full.assassin || 0)) <= Run.capacity(4));
  // A kept assassin does not count against the budget: swapping a 6 for a 7 never costs the prefix a step.
  const six = run.army.find(u => u.type === 'captain').uid;
  const base = others.filter(uid => uid !== six).slice(0, 12);
  const with6 = Run.hostFor(run, base.concat([six])), with7 = Run.hostFor(run, base.concat([sevens[0]]));
  const drop = (h, n) => { const c = Object.assign({}, h); c.assassin = (c.assassin || 0) - n; return c; };
  assert.ok(weight(drop(with7, Math.max(0, (with7.assassin || 0) - (with6.assassin || 0)))) >= weight(with6));
});

test('the masters of Floors I-V grow from their printed army; Floor VI copies the locked lineup', () => {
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
    assert.ok((theirs.captain || 0) > (mine.captain || 0), 'and its own');
    assert.deepEqual(theirs, preview, 'the board holds the copy shown');
  }
});

/* ---------- The lineup step ---------- */
test('the default lineup: all 13 at first with the trap, then the last lineup locked; new pieces wait on the bench', () => {
  const run = Run.newRun({ seed: 4, start: 'grandarmy' });
  assert.equal(run.army.length, 13);
  let d = Run.defaultFielded(run);
  assert.equal(d.length, 13);
  assert.ok(d.some(uid => run.army.find(u => u.uid === uid).type === 'mine'), 'the trap takes the field');
  // Add pieces: they stay on the bench.
  run.lineup = d.slice();
  const fresh = ['captain', 'colonel', 'mine'].map(t => Run.addUnit(run, t).uid);
  d = Run.defaultFielded(run);
  assert.deepEqual(d, run.lineup);
  for (const uid of fresh) assert.ok(d.indexOf(uid) < 0);
  // A smaller lineup locked is offered at its size, and a lineup locked without a trap is kept so.
  const noTrap = run.army.filter(u => u.type !== 'mine').slice(0, 10).map(u => u.uid);
  run.lineup = noTrap.slice();
  assert.deepEqual(Run.defaultFielded(run), noTrap);
  // A lineup piece leaves: its place is filled, and the first trap goes in when the lineup holds none.
  Run.removeUnit(run, noTrap[0]);
  d = Run.defaultFielded(run);
  assert.equal(d.length, 10);
  assert.ok(d.some(uid => run.army.find(u => u.uid === uid).type === 'mine'));
  // The pass 2 case: on Floor III with Tripwire or without, the first fight fields the trap.
  const r3 = fightRun({ act: 3, add: ['seer', 'runner', 'martyr', 'captain'] });
  assert.ok(r3.fight.lineup.some(uid => r3.army.find(u => u.uid === uid).type === 'mine'));
});

test('bench moves: add, remove and swap only in the lineup step; a 14th piece is refused with a reason', () => {
  const run = fightRun({ act: 2, add: ['captain', 'runner'] });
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
    const run = fightRun({ act: 1, seed: 21, add: ['martyr'] });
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
test('the roster holds 20: a 21st piece waits for a dismissal, from every source', () => {
  const run = Run.newRun({ seed: 6, start: 'grandarmy' });
  while (run.army.length < C.ROSTER_CAP) Run.addUnit(run, 'runner');
  assert.equal(Run.addUnit(run, 'runner'), null);
  assert.equal(Run.recruitUnit(run, 'seer'), null);
  // A reward screen waits.
  run.screen = 'reward'; run.pending = { options: [{ kind: 'unit', type: 'captain', quirks: [] }] };
  assert.equal(Run.offerWhy(run, run.pending.options[0]), 'Roster 20/20: dismiss one to take it');
  assert.equal(Run.chooseReward(run, 0), null);
  assert.equal(run.screen, 'reward');
  // Dismiss one (a full roster allows it here), then take it.
  const runner = run.army.find(u => u.type === 'runner' && !u.fights);
  assert.equal(Run.dismissWhy(run, runner.uid), null);
  const silver = run.silver;
  assert.ok(Run.dismiss(run, runner.uid));
  assert.equal(run.silver, silver, 'a piece that never fought pays nothing');
  assert.ok(Run.chooseReward(run, 0));
  assert.equal(run.army.length, C.ROSTER_CAP);
  // The trader and recruit rooms refuse; the events that bring a piece are closed.
  run.screen = 'shop'; run.pending = { units: [{ kind: 'unit', type: 'major', quirks: [], price: 1 }], relics: [], sold: [] };
  assert.equal(Run.buy(run, 'unit', 0), null);
  run.screen = 'recruit'; run.pending = { offers: [{ kind: 'unit', type: 'major', quirks: [] }] };
  assert.equal(Run.recruitPick(run, 0), null);
  run.screen = 'event'; run.pending = { id: 'congregant', outcome: null };
  assert.equal(Run.eventOptions(run)[0].ok, false);
  // The stair brings only what there is room for.
  run.pending = { boss: true }; run.screen = 'reward';
  Run.chooseReward(run, null);
  assert.equal(run.army.length, C.ROSTER_CAP);
  assert.deepEqual(run.reinforced, []);
});

test('Dismiss: 5 silver for a piece that has fought, at camp or the trader, never the last mover, never in a fight', () => {
  const run = Run.newRun({ seed: 6, start: 'grandarmy' });
  const u = run.army.find(x => x.type === 'runner');
  assert.equal(Run.dismissWhy(run, u.uid), 'Only at a rest site, at the trader, or when the roster is full.');
  run.screen = 'camp';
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

test('ability limits: Ironclad fits ranks 3 to 6; a 6 or a 7 carries at most two abilities', () => {
  assert.equal(C.QUIRKS.iron.fits('warlord'), false);
  assert.equal(C.QUIRKS.iron.fits('captain'), true);
  assert.equal(C.QUIRKS.iron.fits('sapper'), true);
  const run = Run.newRun({ seed: 2 });
  for (let i = 0; i < 40; i++) assert.equal(Run.rollAbility(run, 'warlord', ['steady', 'wary']), null);
  assert.equal(Run.rollAbility(run, 'captain', ['steady', 'wary', 'marked']), null);
  assert.ok(Run.rollAbility(run, 'captain', ['steady', 'marked']));
  assert.ok(Run.rollAbility(run, 'major', ['steady', 'wary']), 'a 4 is not limited');
});

/* ---------- Saves ---------- */
test('saves: the lineup step and its host survive a reload; a version 4 save is carried over; older ones are turned away', () => {
  const run = fightRun({ act: 3, add: ['captain', 'colonel'] });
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
  assert.equal(v4.lineup.length, 13);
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
