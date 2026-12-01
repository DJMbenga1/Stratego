'use strict';
/* The lineup step's screens (docs/ROGUELIKE.md 4.2-4.4, pass 3): the preview the lineup screen draws, the ability
 * limits on a promotion, and the interface's keys, coach tip and How to play line. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Engine = require('../js/engine.js');
const C = require('../js/content.js');
const Run = require('../js/run.js');

function lineupRun(seed, add) {
  const run = Run.newRun({ seed: seed || 11, start: 'grandarmy' });
  run.newFloor = false;
  for (const t of add || []) Run.addUnit(run, t);
  run.map.rows[0][0].kind = 'fight';
  Run.enterNode(run, run.map.rows[0][0].id);
  return run;
}
const sameArmy = (a, b) => assert.deepEqual(Object.entries(a).filter(([, n]) => n).sort(), Object.entries(b).filter(([, n]) => n).sort());

test('the preview: the board and both armies, no piece on it, nothing drawn from the run', () => {
  const run = lineupRun(11, ['runner', 'mine', 'colonel']);
  assert.ok(Run.inLineup(run));
  const rng = run.rngState, before = JSON.stringify(run.fight);
  const g = Run.previewGame(run);
  assert.equal(g.pieces.length, 0, 'nothing is placed before the lock');
  assert.equal(g.phase, 'deploy');
  sameArmy(g.armies.enemy, Run.hostFor(run, run.fight.lineup));
  const mine = { banner: 1 };
  for (const uid of run.fight.lineup) { const t = run.army.find(u => u.uid === uid).type; mine[t] = (mine[t] || 0) + 1; }
  sameArmy(g.armies.player, mine);
  assert.equal(run.rngState, rng, 'looking draws nothing');
  assert.equal(JSON.stringify(run.fight), before, 'looking changes nothing');
  // A change of lineup changes the preview, and the lock fights exactly the last preview's armies.
  const out = run.fight.lineup.find(uid => run.army.find(u => u.uid === uid).type === 'colonel') || run.fight.lineup[0];
  assert.ok(Run.benchRemove(run, out));
  const g2 = Run.previewGame(run);
  sameArmy(g2.armies.enemy, Run.hostFor(run, run.fight.lineup));
  assert.ok(Run.lockLineup(run));
  sameArmy(run.fight.game.armies.enemy, g2.armies.enemy);
  sameArmy(run.fight.game.armies.player, g2.armies.player);
  assert.equal(Run.previewGame(run), null, 'no preview once the lineup is locked');
});

test('the preview carries both sides\' rules, as the locked fight does', () => {
  const run = Run.newRun({ seed: 5, start: 'grandarmy' });
  run.newFloor = false;
  run.pos = run.map.rows[2][0].id;
  Run.enterNode(run, run.map.rows[3][0].id);   // the floor's master
  const g = Run.previewGame(run);
  const mods = JSON.stringify(g.mods), twists = JSON.stringify(g.twists);
  Run.lockLineup(run);
  assert.equal(JSON.stringify(run.fight.game.mods), mods);
  assert.equal(JSON.stringify(run.fight.game.twists), twists);
});

test('ability limits hold for a promotion: an Ironclad 6 stays a 6, a 5 with three abilities stays a 5', () => {
  const run = Run.newRun({ seed: 3, start: 'grandarmy' });
  const six = Run.addUnit(run, 'captain'); six.quirks = ['iron'];
  const five = Run.addUnit(run, 'colonel'); five.quirks = ['iron'];
  const crowded = Run.addUnit(run, 'colonel'); crowded.quirks = ['steady', 'rally', 'wary'];
  const cursed = Run.addUnit(run, 'colonel'); cursed.quirks = ['steady', 'rally', 'marked'];
  assert.match(Run.promoteWhy(six), /Ironclad/);
  assert.equal(Run.canPromote(six), false);
  assert.equal(Run.promote(run, six.uid), null);
  assert.equal(six.type, 'captain');
  assert.equal(Run.promoteWhy(five), null, 'an Ironclad 5 may become a 6');
  assert.match(Run.promoteWhy(crowded), /two abilities/);
  assert.equal(Run.campTrain(run, crowded.uid), null);
  assert.equal(Run.promoteWhy(cursed), null, 'a curse is not an ability');
  assert.match(Run.promoteWhy(Run.addUnit(run, 'warlord')), /highest/);
  // The rewards and the trader offer only what may be promoted.
  run.screen = 'shop';
  run.silver = 999;
  assert.equal(Run.buy(run, 'promote', six.uid), null);
  assert.equal(run.silver, 999, 'a refused Training costs nothing');
});

test('the lineup screen: keys, the coach tip, How to play, and no weight named', () => {
  const ui = fs.readFileSync(path.join(__dirname, '..', 'js', 'ui.js'), 'utf8');
  assert.match(ui, /lock: 'F'/, 'Lock lineup has its key');
  assert.match(ui, /'dismiss-yes': 'Y'/);
  assert.match(ui, /'dismiss-pick': 'D'/);
  assert.match(ui, /'dismiss-ask'\]/, 'each Dismiss button is numbered');
  assert.match(ui, /lineup: \(\) => `Choose who takes the field/, 'the coach explains the lineup once');
  assert.match(ui, /roster: \(\) => `Your roster holds/, 'and the full roster');
  assert.match(ui, /<h3>Who takes the field<\/h3>/, 'How to play has the lineup');
  assert.match(ui, /The horrors answer the strength you field/);
  for (const name of ['unitStrength', 'hostList', 'shrinkSteps', 'STRENGTH', 'budget(']) assert.ok(ui.indexOf(name) < 0, name);
  // No emoji or unicode icon stands for a button on the lineup screen.
  const block = ui.slice(ui.indexOf('function lineupChip'), ui.indexOf('function lineupRoster'));
  assert.ok(!/[←-⇿☀-➿]/.test(block.replace(/'★'|'◉'/g, '')), 'no arrows or symbols as icons');
});

test('Dismiss from a full roster frees room for the piece that waits', () => {
  const run = Run.newRun({ seed: 8, start: 'grandarmy' });
  while (Run.hasRoom(run)) Run.addUnit(run, 'runner');
  run.screen = 'recruit';
  run.pending = { offers: [{ kind: 'unit', type: 'colonel', quirks: [] }] };
  assert.equal(Run.offerWhy(run, run.pending.offers[0]), Run.ROSTER_FULL);
  assert.equal(Run.recruitPick(run, 0), null, 'the screen waits');
  const u = run.army.find(x => x.type === 'runner');
  assert.equal(Run.dismissWhy(run, u.uid), null);
  assert.ok(Run.dismiss(run, u.uid));
  assert.equal(Run.offerWhy(run, run.pending.offers[0]), null);
  assert.ok(Run.recruitPick(run, 0));
  assert.equal(run.army.length, C.ROSTER_CAP);
  assert.ok(run.army.some(x => x.type === 'colonel'));
});

/* ---------- Pass 3 review fixes ---------- */
function fullRun(start, seed) {
  const run = Run.newRun({ seed: seed || 8, start: start || 'grandarmy' });
  run.newFloor = false;
  while (Run.hasRoom(run)) Run.addUnit(run, 'runner');
  return run;
}

test('review: a piece a reward card names cannot be dismissed, and a card whose piece is gone cannot be taken', () => {
  const run = fullRun();
  const named = run.army.find(u => u.type === 'seer'), other = run.army.find(u => u.type === 'runner');
  run.screen = 'reward';
  run.pending = { options: [{ kind: 'unit', type: 'runner', quirks: [] }, { kind: 'promote', uid: named.uid }, { kind: 'relic', id: 'tripwire' }] };
  assert.match(Run.dismissWhy(run, named.uid), /card here names it/);
  assert.equal(Run.dismiss(run, named.uid), null);
  assert.ok(run.army.some(u => u.uid === named.uid));
  assert.equal(Run.dismissWhy(run, other.uid), null, 'any other piece may go');
  // Should the piece go by any other way, the card cannot be taken and the reward is not spent.
  Run.removeUnit(run, named.uid);
  assert.ok(Run.offerWhy(run, run.pending.options[1]));
  assert.equal(Run.chooseReward(run, 1), null);
  assert.equal(run.screen, 'reward');
  assert.ok(run.pending, 'the reward waits');
});

test('review: a 6 or a 7 with two abilities is offered no armour or gears refit, and a stale refit is refused unspent', () => {
  for (const type of ['captain', 'warlord']) {
    for (let seed = 1; seed <= 12; seed++) {
      const run = Run.newRun({ seed, start: 'works' });
      run.army = [];   // the full piece is the only one a refit could name
      const u = Run.addUnit(run, type); u.quirks = ['slayer', 'sense'];
      run.parts = 9;
      assert.deepEqual(Run.refitOffers(run).filter(o => o.what !== 'rank'), []);
      for (const o of Run.refitOffers(run)) if (o.what !== 'rank') assert.notEqual(o.uid, u.uid, `${type} offered ${o.what}`);
    }
    const run = Run.newRun({ seed: 3, start: 'works' });
    const u = Run.addUnit(run, type); u.quirks = ['quick', 'fleet'].filter(q => C.QUIRKS[q].fits(type)).concat(['slayer', 'sense']).slice(0, 2);
    run.parts = 3; run.screen = 'reward';
    run.pending = { options: [{ kind: 'refit', what: 'armour', uid: u.uid }, { kind: 'refit', what: 'gears', uid: u.uid }] };
    for (const i of [0, 1]) {
      assert.match(Run.offerWhy(run, run.pending.options[i]), /two abilities|never go together|already/);
      assert.equal(Run.chooseReward(run, i), null);
    }
    assert.equal(run.parts, 3, 'no parts spent');
    assert.equal(u.quirks.length, 2);
  }
  assert.match(Run.gainWhy('captain', ['slayer', 'sense'], 'steady'), /two abilities/);
  assert.equal(Run.gainWhy('captain', ['slayer', 'marked'], 'steady'), null, 'a curse is not an ability');
});

test('review: the Order Book turns only a 3 that may be a 6', () => {
  const run = Run.newRun({ seed: 4, start: 'grandarmy' });
  run.relics.push('grimoire');
  run.army = run.army.filter(u => u.type !== 'sapper');
  const full = Run.addUnit(run, 'sapper'); full.quirks = ['steady', 'slayer', 'sense'];
  run.screen = 'event'; run.pending = { id: 'orderbook', outcome: null };
  assert.equal(Run.eventOptions(run)[0].ok, false, 'a 3 with three abilities cannot become a 6');
  assert.equal(Run.eventChoose(run, 0), null);
  const fit = Run.addUnit(run, 'sapper'); fit.quirks = ['steady'];
  assert.equal(Run.eventOptions(run)[0].ok, true);
  assert.ok(Run.eventChoose(run, 0));
  assert.equal(fit.type, 'captain');
  assert.equal(full.type, 'sapper');
});

test('review: on an event, Dismiss is open only when a choice adds a piece; the Kennel cannot lose its Terrier first', () => {
  const run = fullRun('kennel', 5);
  run.screen = 'event'; run.pending = { id: 'kennel', outcome: null };
  assert.equal(Run.eventAddsUnit(run), false);
  for (const u of run.army) assert.ok(Run.dismissWhy(run, u.uid), 'nothing may be dismissed at the Kennel Door');
  // Should every runner go, both choices close rather than throw, and no sanity is taken.
  const s0 = run.sanity;
  run.army = run.army.filter(u => u.type !== 'runner');
  assert.deepEqual(Run.eventOptions(run).map(o => o.ok), [false, false]);
  assert.equal(Run.eventChoose(run, 0), null);
  assert.equal(Run.eventChoose(run, 1), null);
  assert.equal(run.sanity, s0);
  // The woman on the stair adds a piece: there a full roster may make room.
  const r2 = fullRun('grandarmy', 6);
  r2.screen = 'event'; r2.pending = { id: 'congregant', outcome: null };
  assert.equal(Run.eventAddsUnit(r2), true);
  const u = r2.army.find(x => x.type === 'runner');
  assert.equal(Run.dismissWhy(r2, u.uid), null);
  assert.ok(Run.dismiss(r2, u.uid));
  assert.equal(Run.eventOptions(r2)[0].ok, true);
  // Every event option that adds a piece says so.
  for (const e of C.EVENTS) for (const o of e.options) if (/addUnit\(/.test(String(o.apply))) assert.ok(o.addsUnit, `${e.id}: ${o.label}`);
});

test('review: the printed lines say what the code does (depth 1, Floor VI 7s, Tripwire), and the slip shows only where a piece is offered', () => {
  const ui = fs.readFileSync(path.join(__dirname, '..', 'js', 'ui.js'), 'utf8');
  const readme = fs.readFileSync(path.join(__dirname, '..', 'README.md'), 'utf8');
  assert.ok(!/one more mover/.test(C.DEPTHS[0]));
  assert.match(C.DEPTHS[0], /Floor VI/);
  for (const t of [ui, readme]) assert.match(t, /three 7s meet two \(the Floor VI masters copy your own lineup instead\)/);
  for (const t of [C.RELICS.tripwire.howto, readme]) { assert.ok(!/keeps a trap on the board/.test(t)); }
  assert.match(C.RELICS.tripwire.howto, /lineup you lock without one stays/);
  assert.match(ui, /Run\.eventAddsUnit\(run\) \? rosterFull\(\)/);
  assert.match(ui, /No piece to take it/);
});
