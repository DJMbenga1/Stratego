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

test('no ability blocks a promotion (1 Dec 2026): an Ironclad 6 becomes a 7 and keeps it, a 5 with three abilities becomes a 6 with three', () => {
  const run = Run.newRun({ seed: 3, start: 'grandarmy' });
  const six = Run.addUnit(run, 'captain'); six.quirks = ['iron'];
  const five = Run.addUnit(run, 'colonel'); five.quirks = ['iron'];
  const crowded = Run.addUnit(run, 'colonel'); crowded.quirks = ['steady', 'rally', 'wary'];
  const cursed = Run.addUnit(run, 'colonel'); cursed.quirks = ['steady', 'rally', 'marked'];
  for (const u of [six, five, crowded, cursed]) assert.equal(Run.promoteWhy(u), null);
  assert.equal(Run.canPromote(six), true);
  const r = Run.promote(run, six.uid);
  assert.equal(six.type, 'warlord');
  assert.deepEqual(six.quirks, ['iron'], 'the engine runs Ironclad on a 7, so it keeps it');
  assert.deepEqual(r.changed, []);
  assert.ok(Run.campTrain(Object.assign(run, { screen: 'camp', pending: {} }), crowded.uid));
  assert.equal(crowded.type, 'captain');
  assert.deepEqual(crowded.quirks, ['steady', 'rally', 'wary']);
  assert.match(Run.promoteWhy(Run.addUnit(run, 'warlord')), /highest/);
  // The trader trains it as well.
  run.screen = 'shop'; run.pending = { units: [], relics: [], sold: [] };
  run.silver = 999;
  assert.ok(Run.buy(run, 'promote', five.uid));
  assert.equal(five.type, 'captain');
  assert.deepEqual(five.quirks, ['iron']);
});
test('the lineup screen: keys, How to play, and no weight named', () => {
  const ui = fs.readFileSync(path.join(__dirname, '..', 'js', 'ui.js'), 'utf8');
  assert.match(ui, /start: 'F', lock: 'R'/, 'Start fight and recovery Arrange have their keys');
  assert.doesNotMatch(ui, /data-act="(?:army-lineup|edit-lineup)"|fightAction\('edit-lineup'/, 'no separate lineup editor controls');
  assert.doesNotMatch(ui, /data-act="go"/, 'combat starts from Arrange');
  assert.match(ui, /'dismiss-yes': 'Y'/);
  assert.match(ui, /'dismiss-pick': 'D'/);
  assert.match(ui, /'dismiss-ask'\]/, 'each Dismiss button is numbered');
  // How to play's Your army (the basic rules, owner 9 Dec 2026): Arrange, the field and the roster with no limit.
  assert.match(ui, /<h3>Your army<\/h3>/, 'How to play has the lineup');
  assert.match(ui, /Every fight opens at <b>Arrange<\/b>: choose who takes the field/);
  assert.match(ui, /Your roster has no limit/);
  for (const name of ['unitStrength', 'hostList', 'shrinkSteps', 'STRENGTH', 'budget(']) assert.ok(ui.indexOf(name) < 0, name);
  // No emoji or unicode icon stands for a button on the lineup screen.
  const block = ui.slice(ui.indexOf('function lineupChip'), ui.indexOf('function lineupRoster'));
  assert.ok(!/[←-⇿☀-➿]/.test(block.replace(/'★'|'◉'/g, '')), 'no arrows or symbols as icons');
});

test('an editable arrangement keeps its draft through a save and records only the setup that enters battle', () => {
  const run = lineupRun(11, Array(8).fill('runner'));
  assert.ok(Run.lockLineup(run, true));
  assert.equal(run.fight.game.phase, 'deploy');
  assert.ok(Run.canEditLineup(run));
  assert.equal(run.aiMemo, undefined);
  assert.ok(Run.editLineup(run));
  const resumed = Run.sanitize(JSON.parse(JSON.stringify(run)));
  assert.ok(Run.inLineup(resumed));
  const previous = resumed.fight.game;
  assert.ok(Run.lockLineup(resumed, true));
  assert.equal(resumed.fight.game, previous);
  assert.ok(Run.editLineup(resumed));
  assert.ok(Run.benchSwap(resumed, resumed.fight.lineup[0], resumed.fight.bench[0]));
  assert.ok(Run.lockLineup(resumed, true));
  assert.notEqual(resumed.fight.game, previous);
  assert.equal(resumed.aiMemo, undefined);
  assert.ok(Run.beginFight(resumed));
  assert.equal(resumed.fight.game.phase, 'battle');
  assert.equal(resumed.aiMemo.vols.length, 1);
  assert.ok(!Run.canEditLineup(resumed));
});

test('Dismiss on a recruit screen is a free choice: the piece is taken whether or not one goes', () => {
  const run = Run.newRun({ seed: 8, start: 'grandarmy' });
  while (run.army.length < 25) Run.addUnit(run, 'runner');
  run.screen = 'recruit';
  run.pending = { offers: [{ kind: 'unit', type: 'colonel', quirks: [] }] };
  assert.equal(Run.offerWhy(run, run.pending.offers[0]), null);
  const u = run.army.find(x => x.type === 'runner');
  assert.equal(Run.dismissWhy(run, u.uid), null);
  assert.ok(Run.dismiss(run, u.uid));
  assert.equal(Run.offerWhy(run, run.pending.offers[0]), null);
  assert.ok(Run.recruitPick(run, 0));
  assert.equal(run.army.length, 25);
  assert.ok(run.army.some(x => x.type === 'colonel'));
});
/* ---------- Pass 3 review fixes ---------- */
function fullRun(start, seed) {
  const run = Run.newRun({ seed: seed || 8, start: start || 'grandarmy' });
  run.newFloor = false;
  while (run.army.length < 25) Run.addUnit(run, 'runner');   // a big roster (there is no cap)
  return run;
}

test('review: a piece a reward card names cannot be dismissed, and a card whose piece is gone cannot be taken', () => {
  const run = fullRun();
  const named = Run.addUnit(run, 'seer'), other = run.army.find(u => u.type === 'runner');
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

test('no ability limit: a 6 or a 7 with two abilities is offered armour and gears like any piece; a refit of one it has adds a copy (stacking), and one past its max is refused unspent', () => {
  for (const type of ['captain', 'warlord']) {
    let armour = 0, gears = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const run = Run.newRun({ seed, start: 'works' });
      run.army = [];   // the piece with two abilities is the only one a refit could name
      const u = Run.addUnit(run, type); u.quirks = ['slayer', 'sense'];
      run.parts = 9;
      for (const o of Run.refitOffers(run)) { if (o.what === 'armour') armour++; if (o.what === 'gears') gears++; assert.equal(o.uid, u.uid); }
    }
    assert.ok(armour > 0 && gears > 0, `${type}: offered armour ${armour}, gears ${gears}`);
    const run = Run.newRun({ seed: 3, start: 'works' });
    const u = Run.addUnit(run, type); u.quirks = ['steady', 'quick', 'slayer', 'sense'];
    run.parts = 3; run.screen = 'reward';
    run.pending = { options: [{ kind: 'refit', what: 'armour', uid: u.uid }, { kind: 'refit', what: 'gears', uid: u.uid }] };
    // Stacking (docs/STACKING.md 4.3): armour on a Steady piece makes it Steady twice.
    for (const i of [0, 1]) assert.equal(Run.offerWhy(run, run.pending.options[i]), null);
    assert.ok(Run.chooseReward(run, 0));
    assert.equal(run.parts, 0);
    assert.deepEqual(u.quirks.filter(q => q === 'steady'), ['steady', 'steady']);
    // Gears past Light-footed's max (six copies) would change nothing: refused, and nothing spent.
    u.quirks = u.quirks.concat(Array(5).fill('quick'));
    run.parts = 3; run.screen = 'reward';
    run.pending = { options: [{ kind: 'refit', what: 'gears', uid: u.uid }] };
    assert.match(Run.offerWhy(run, run.pending.options[0]), /no further/);
    assert.equal(Run.chooseReward(run, 0), null);
    assert.equal(run.parts, 3, 'no parts spent');
  }
  assert.equal(Run.gainWhy('captain', ['slayer', 'sense'], 'steady'), null);
  // Gears (Light-footed) add nothing to a Fleet piece, so they are never offered to one.
  for (let seed = 1; seed <= 12; seed++) {
    const run = Run.newRun({ seed, start: 'works' });
    run.army = [];
    const u = Run.addUnit(run, 'major'); u.quirks = ['fleet'];
    run.parts = 9;
    assert.ok(!Run.refitOffers(run).some(o => o.what === 'gears'));
  }
});
test('the Order Book turns any 3 into a 6, keeping its abilities (no limit holds it back)', () => {
  const run = Run.newRun({ seed: 4, start: 'grandarmy' });
  run.relics.push('lantern');
  run.army = run.army.filter(u => u.type !== 'sapper');
  const full = Run.addUnit(run, 'sapper'); full.quirks = ['steady', 'slayer', 'sense'];
  run.screen = 'event'; run.pending = { id: 'orderbook', outcome: null };
  // Stacking: reading it gives another Bull’s-eye Lantern (the Annotated Catalogue merged into it in the relic audit's
  // part 5b), held or not; taking up the calling is its second choice.
  assert.equal(Run.eventOptions(run)[0].ok, true);
  assert.equal(Run.eventOptions(run)[1].ok, true, 'a 3 with three abilities may become a 6');
  assert.ok(Run.eventChoose(run, 1));
  assert.equal(full.type, 'captain');
  assert.deepEqual(full.quirks, ['steady', 'slayer', 'sense']);
  const two = Run.newRun({ seed: 4, start: 'grandarmy' });
  two.relics.push('lantern');
  two.screen = 'event'; two.pending = { id: 'orderbook', outcome: null };
  assert.ok(Run.eventChoose(two, 0));
  assert.equal(two.relics.filter(id => id === 'lantern').length, 2, 'a second Lantern');
});
test('on an event Dismiss is never open (nothing needs room); the Kennel cannot lose its Terrier first; an event that adds a piece is open with any roster', () => {
  const run = fullRun('kennel', 5);
  run.screen = 'event'; run.pending = { id: 'kennel', outcome: null };
  assert.equal(Run.eventAddsUnit, undefined);
  for (const u of run.army) assert.ok(Run.dismissWhy(run, u.uid), 'nothing may be dismissed at the Kennel Door');
  // Should every runner go, both choices close rather than throw, and no sanity is taken.
  const s0 = run.sanity;
  run.army = run.army.filter(u => u.type !== 'runner');
  assert.deepEqual(Run.eventOptions(run).map(o => o.ok), [false, false]);
  assert.equal(Run.eventChoose(run, 0), null);
  assert.equal(Run.eventChoose(run, 1), null);
  assert.equal(run.sanity, s0);
  // The woman on the stair adds a piece, however many the roster holds.
  const r2 = fullRun('grandarmy', 6);
  r2.screen = 'event'; r2.pending = { id: 'congregant', outcome: null };
  assert.equal(Run.dismissWhy(r2, r2.army[0].uid), Run.DISMISS_WHERE);
  assert.equal(Run.eventOptions(r2)[0].ok, true);
  const n = r2.army.length;
  assert.ok(Run.eventChoose(r2, 0));
  assert.equal(r2.army.length, n + 1);
  // No event option speaks of a roster limit.
  for (const e of C.EVENTS) for (const o of e.options) { assert.ok(!o.addsUnit); assert.ok(!/Roster|no room/.test(String(o.hint))); }
});
test('review: the printed lines say what the code does (depth 1, Floor VI 7s, the Gamekeeper’s Tripwire), and the slip shows only where a piece is offered', () => {
  const ui = fs.readFileSync(path.join(__dirname, '..', 'js', 'ui.js'), 'utf8');
  const readme = fs.readFileSync(path.join(__dirname, '..', 'README.md'), 'utf8');
  // The Host Swells, a reserve since the new Terror ladder (docs/TERRORS.md 15).
  assert.ok(!/one more mover/.test(C.TERROR_RESERVES.swell.line));
  assert.match(C.TERROR_RESERVES.swell.line, /Floor VI/);
  for (const t of [ui, readme]) assert.match(t, /Turncoats/);
  for (const t of [C.RELICS.tripwire.howto, readme]) { assert.ok(!/keeps a trap on the board/.test(t)); }
  assert.match(C.RELICS.tripwire.howto, /lineup you lock without one stays/);
  assert.ok(!/rosterFull|eventAddsUnit|ROSTER_CAP|hasRoom/.test(ui), 'no roster limit is drawn anywhere');
  assert.match(ui, /dismissBtn\(\)/, 'Dismiss sits beside the way to decline');
  assert.match(ui, /No piece to take it/);
});
