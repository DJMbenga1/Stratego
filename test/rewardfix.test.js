'use strict';
/* Roguelike pass 4, review fixes: a promotion asks that every ability fit the new role (as Retrain does); the
 * printed lines about kinds say what the code does; Study rolls for the piece's role now and the tutor teaches one
 * lesson a piece; the elite's heading reads the fight's kind; the Floor VI master turns up no find; the Drill's
 * Retrain card leans toward the lineup; the bot values a camp by its callings and Study. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const C = require('../js/content.js');
const Run = require('../js/run.js');

const fresh = (seed, start, act) => { const r = Run.newRun({ seed, start: start || 'grandarmy' }); r.act = act || 1; r.newFloor = false; return r; };
const ui = fs.readFileSync(path.join(__dirname, '..', 'js', 'ui.js'), 'utf8');

test('a promotion refuses a role an ability does not fit: Light-footed or Fleet 1 to runner, Forgery-sense to a 3', () => {
  const ga = fresh(1, 'grandarmy', 2);
  const one = ga.army.find(x => x.type === 'assassin');
  one.quirks = ['quick'];
  assert.deepEqual(Run.promoteTargets(one, ga), ['seer'], 'Light-footed fits the seer and not the runner');
  assert.match(Run.promoteWhy(one, ga, 'runner'), /Light-footed does not fit/);
  assert.equal(Run.promote(ga, one.uid, false, 'runner'), null);
  assert.equal(one.type, 'assassin');
  ga.screen = 'camp'; ga.pending = {};
  assert.equal(Run.campTrain(ga, one.uid, 'runner'), null, 'camp Train refuses it too');
  const two = Run.addUnit(ga, 'martyr'); two.quirks = ['fleet'];
  assert.deepEqual(Run.promoteTargets(two, ga), ['seer']);
  const rn = ga.army.find(x => x.type === 'runner'); rn.quirks = ['sense'];
  assert.match(Run.promoteWhy(rn, ga, 'sapper'), /Forgery-sense does not fit an /);
  assert.equal(Run.canPromote(rn, ga), false);
  // The line of rank asks the same: a Fleet 5 stays a 5 (Fleet fits ranks 5 and below), a track included.
  const five = ga.army.find(x => x.type === 'colonel'); five.quirks = ['fleet'];
  assert.match(Run.promoteWhy(five), /Fleet does not fit/);
  assert.equal(Run.promote(ga, five.uid, true), null);
  // A curse is not an ability: Marked fits every role.
  const cursed = Run.addUnit(ga, 'assassin'); cursed.quirks = ['marked'];
  assert.deepEqual(Run.promoteTargets(cursed, ga), ['runner', 'seer']);
  // The Drill card never offers a refused calling.
  for (let s = 1; s <= 60; s++) {
    const r = fresh(s, 'grandarmy', 2);
    for (const u of r.army) if (u.type === 'assassin' || u.type === 'martyr') u.quirks = ['quick'];
    for (const u of r.army) if (u.type === 'runner') u.quirks = ['sense'];
    const o = Run.drillOffer(r);
    if (o && o.kind === 'promote') for (const c of o.choices) assert.equal(Run.promoteWhy(r.army.find(x => x.uid === o.uid), r, c.to), null);
  }
});

test('kinds: a calling keeps its kind, the line of rank does not, and the printed lines say so', () => {
  const dig = fresh(1, 'dig', 2);
  const jackdaw = dig.army.find(x => x.type === 'seer');
  assert.deepEqual(Run.callingsOf(jackdaw, dig), ['sapper'], 'the line of rank goes up whatever its kind');
  const terrier = dig.army.find(x => x.type === 'runner');
  assert.equal(Run.promoteWhy(terrier, dig), 'An animal stays one: no calling of its kind is above it.');
  const works = fresh(1, 'works', 2);
  assert.match(Run.promoteWhy(works.army.find(x => x.type === 'runner'), works), /^A machine stays one/);
  assert.doesNotMatch(ui, /Animals and machines stay their kind\./, 'the old line, false for the line of rank, is gone');
  assert.match(ui, /A calling or a retraining keeps an animal or a machine its kind/);
  assert.match(fs.readFileSync(path.join(__dirname, '..', 'README.md'), 'utf8'), /Ratcatcher may be trained into its Mastiff/);
});

test('Study after a camp Retrain offers abilities that fit the new role', () => {
  const ga = fresh(1, 'grandarmy', 2);
  ga.screen = 'camp'; ga.pending = {}; ga.sanity = 50;
  const seer = ga.army.find(x => x.type === 'seer'); seer.quirks = [];
  ga.pending.study = { [seer.uid]: ['quick', 'fleet'] };
  ga.pending.studyType = { [seer.uid]: 'seer' };
  assert.ok(Run.campRetrain(ga, seer.uid));
  assert.equal(seer.type, 'runner');
  assert.equal(Run.teachWhy(ga, seer), null);
  const qs = Run.studyChoices(ga, seer.uid);
  assert.ok(qs.length > 0, 'a piece shown as able to study has abilities to choose');
  for (const q of qs) assert.equal(Run.gainWhy(seer.type, seer.quirks, q), null);
  assert.ok(Run.campStudy(ga, seer.uid, qs[0]));
  // A roll kept from before p.studyType (an older save) is rolled again once the role moved.
  const r = fresh(2, 'grandarmy', 2); r.screen = 'camp'; r.pending = {}; r.sanity = 50;
  const s2 = r.army.find(x => x.type === 'seer'); s2.quirks = [];
  r.pending.study = { [s2.uid]: ['quick', 'fleet'] };
  assert.ok(Run.campRetrain(r, s2.uid));
  assert.ok(Run.studyChoices(r, s2.uid).length > 0);
});

test('the trader: Training a piece rolls its tutor choices again; the tutor teaches one lesson a piece a visit', () => {
  const ga = fresh(3, 'grandarmy', 2);
  ga.silver = 500; ga.screen = 'shop'; ga.pending = { units: [], relics: [], sold: [] };
  const col = ga.army.find(x => x.type === 'colonel');
  const qs = Run.studyChoices(ga, col.uid);
  assert.equal(qs.length, 2);
  assert.ok(Run.buy(ga, 'teach', col.uid, qs[0]));
  const silver = ga.silver;
  assert.equal(Run.buy(ga, 'teach', col.uid, qs[1]), null, 'the other of the two is not for sale too');
  assert.equal(ga.silver, silver);
  assert.equal(col.quirks.length, 1);
  assert.deepEqual(Run.studyChoices(ga, col.uid), []);
  assert.match(Run.studyWhy(ga, col), /lesson this visit/);
  // Training moves the role: its kept choices are dropped.
  const one = ga.army.find(x => x.type === 'assassin'); one.quirks = [];
  ga.pending.study[one.uid] = ['wary', 'steady'];
  assert.ok(Run.buy(ga, 'promote', one.uid, 'runner'));
  for (const q of Run.studyChoices(ga, one.uid)) assert.equal(Run.gainWhy('runner', one.quirks, q), null);
  assert.ok(Run.studyChoices(ga, one.uid).length > 0);
  // The interface asks studyWhy, so a taught piece shows why it cannot study.
  assert.match(ui, /Run\.studyWhy\(run, v\)/);
});

test('an elite screen keeps its heading when a lesson stands in for a relic', () => {
  let seen = 0;
  for (let seed = 1; seed <= 60 && !seen; seed++) {
    const run = fresh(seed, 'grandarmy', 2);
    run.map.rows[0][0].kind = 'elite'; Run.enterNode(run, run.map.rows[0][0].id);
    Run.lockLineup(run); Run.beginFight(run);
    const g = run.fight.game; g.phase = 'over'; g.winner = 'player'; g.reason = 'banner';
    Run.endFight(run);
    const p = run.screen === 'find' ? run.pending.then : run.pending;
    assert.equal(p.elite, true);
    if (p.options.filter(o => o.kind === 'relic').length < 2) seen++;
  }
  assert.ok(seen, 'some elite screen has fewer than two relics');
  assert.match(ui, /const elite = !p\.boss && \(p\.elite \|\|/);
});

test('the Floor VI master turns up no find for the Dig: the descent ends with nothing promised', () => {
  for (let seed = 1; seed <= 30; seed++) {
    const d = fresh(seed, 'dig', C.ACTS.length);
    d.pos = d.map.rows[2][0].id; Run.enterNode(d, d.map.rows[3][0].id);
    Run.lockLineup(d); Run.beginFight(d);
    const g = d.fight.game; g.phase = 'over'; g.winner = 'player'; g.reason = 'banner';
    Run.endFight(d);
    assert.equal(d.screen, 'over');
    assert.ok(!d.result.find, `seed ${seed}: ${d.result.find}`);
  }
});

test('the Drill’s Retrain card leans toward the last lineup, as Teach and promotion do', () => {
  let fielded = 0, total = 0, even = 0, lean = 0;
  for (let seed = 1; seed <= 400; seed++) {
    const r = fresh(seed, 'grandarmy', 2);
    const re = r.army.filter(u => !Run.retrainWhy(r, u));
    if (re.length < 2) continue;
    r.lineup = [re[0].uid];
    const o = Run.drillOffer(r);
    if (!o || o.kind !== 'retrain') continue;
    total++; if (o.uid === re[0].uid) fielded++;
    even += 1 / re.length; lean += C.DRILL_FIELDED / (C.DRILL_FIELDED + re.length - 1);
  }
  assert.ok(total > 20, `retrain cards: ${total}`);
  // Named about as often as the 3:1 weight says, and well above an even pick.
  assert.ok(fielded > (even + lean) / 2, `the fielded piece named ${fielded} of ${total} (even ${even.toFixed(1)}, leaning ${lean.toFixed(1)})`);
  assert.match(ui, /a Teach, promotion or Retrain card names a piece of your last lineup/);
});

test('the bot values a rest site by callings and Study', () => {
  const bot = fs.readFileSync(path.join(__dirname, '..', 'tools', 'playbot', 'players.js'), 'utf8');
  assert.doesNotMatch(bot, /army\.some\(Run\.canPromote\)/);
  assert.match(bot, /Run\.canPromote\(u, run\) \|\| !Run\.teachWhy\(run, u\)/);
});
