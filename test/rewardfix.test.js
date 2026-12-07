'use strict';
/* Roguelike pass 4, review fixes (and the no-caps pass of 1 December 2026: a promotion keeps every ability its new
 * role runs, and is never refused for one); the
 * printed lines about kinds say what the code does; Study rolls for the piece's role now and the tutor teaches one
 * lesson a piece; the elite's heading reads the fight's kind; the Floor VI master turns up no find; the Drill's
 * Retrain card leans toward the lineup; the bot values a camp by its callings and Study. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const C = require('../js/content.js');
const Engine = require('../js/engine.js');
const Run = require('../js/run.js');

const fresh = (seed, start, act, flags) => { const r = Run.newRun({ seed, start: start || 'grandarmy', flags }); r.act = act || 1; r.newFloor = false; return r; };
const ui = fs.readFileSync(path.join(__dirname, '..', 'js', 'ui.js'), 'utf8');

test('no caps (1 Dec 2026): a promotion is never refused for an ability; it keeps every one its new role runs, and turns one it cannot', () => {
  const ga = fresh(1, 'grandarmy', 2);
  const one = ga.army.find(x => x.type === 'assassin');
  one.quirks = ['quick'];
  assert.deepEqual(Run.promoteTargets(one, ga), ['runner', 'seer'], 'Light-footed holds back no calling');
  assert.equal(Run.promoteWhy(one, ga, 'runner'), null);
  ga.screen = 'camp'; ga.pending = {};
  assert.match(Run.campTrain(ga, one.uid, 'runner'), /now a/);
  assert.equal(one.type, 'runner');
  assert.deepEqual(one.quirks, ['quick'], 'kept: the engine runs it on a runner');
  const two = Run.addUnit(ga, 'martyr'); two.quirks = ['fleet'];
  assert.deepEqual(Run.promoteTargets(two, ga), ['runner', 'seer']);
  const rn = ga.army.find(x => x.type === 'runner' && x !== one); rn.quirks = ['sense'];
  assert.equal(Run.promoteWhy(rn, ga, 'sapper'), null, 'a Forgery-sense runner may become a 3');
  assert.ok(Run.promote(ga, rn.uid, false, 'sapper'));
  assert.deepEqual(rn.quirks, ['sense']);
  // The line of rank too: a Fleet 5 becomes a 6, a Giant-killer 4 a 5, by a track as well.
  const five = Run.addUnit(ga, 'colonel'); five.quirks = ['fleet'];
  assert.equal(Run.promoteWhy(five), null);
  const r5 = Run.promote(ga, five.uid, true);
  assert.equal(five.type, 'captain'); assert.deepEqual(five.quirks, ['fleet']); assert.deepEqual(r5.changed, []);
  const four = ga.army.find(x => x.type === 'major'); four.quirks = ['slayer'];
  assert.ok(Run.promote(ga, four.uid));
  assert.equal(four.type, 'colonel'); assert.deepEqual(four.quirks, ['slayer']);
  // An ability the engine cannot run on the new role (only a trap's run on a trap) becomes another of its tier.
  const odd = Run.addUnit(ga, 'runner'); odd.quirks = ['barbed', 'creeping', 'steady'];
  const r = Run.promote(ga, odd.uid, false, 'sapper');
  assert.equal(odd.type, 'sapper');
  assert.equal(r.changed.length, 2);
  for (const c of r.changed) {
    assert.ok(c.to, `${c.from} turned`);
    assert.equal(C.QUIRKS[c.to].tier, C.QUIRKS[c.from].tier, 'of the same tier');
    assert.ok(C.QUIRKS[c.to].fits('sapper') && C.abilityRuns(c.to, 'sapper'));
  }
  assert.ok(odd.quirks.indexOf('steady') >= 0 && odd.quirks.indexOf('barbed') < 0 && odd.quirks.indexOf('creeping') < 0);
  assert.equal(new Set(odd.quirks).size, odd.quirks.length, 'no ability twice');
  assert.match(Run.changedText(r), /does not work for its new role: it becomes/);
  // The screens tell it: the reward card, camp Train and the trader's Training all add the line.
  const g2 = fresh(2, 'grandarmy', 2), o2 = Run.addUnit(g2, 'runner'); o2.quirks = ['barbed'];
  g2.screen = 'reward'; g2.pending = { options: [{ kind: 'promote', uid: o2.uid, choices: [{ to: 'sapper' }] }] };
  assert.match(Run.chooseReward(g2, 0, 0), /Barbed does not work for its new role: it becomes /);
  // A curse is not an ability: Marked runs on every role and stays.
  const cursed = Run.addUnit(ga, 'assassin'); cursed.quirks = ['marked'];
  assert.deepEqual(Run.promoteTargets(cursed, ga), ['runner', 'seer']);
  assert.ok(Run.promote(ga, cursed.uid, false, 'runner'));
  assert.deepEqual(cursed.quirks, ['marked']);
  // The Drill card offers every calling.
  for (let s = 1; s <= 30; s++) {
    const r1 = fresh(s, 'grandarmy', 2);
    for (const u of r1.army) if (u.type === 'assassin' || u.type === 'martyr') u.quirks = ['quick'];
    const o = Run.drillOffer(r1);
    if (o && o.kind === 'promote') for (const c of o.choices) assert.equal(Run.promoteWhy(r1.army.find(x => x.uid === o.uid), r1, c.to), null);
  }
  // Retrain keeps them the same way: a Fleet seer becomes a runner.
  const s2 = Run.addUnit(ga, 'seer'); s2.quirks = ['fleet'];
  assert.equal(Run.retrainWhy(ga, s2), null);
  assert.ok(Run.retrain(ga, s2.uid));
  assert.deepEqual(s2.quirks, ['fleet']);
});
test('kinds: a calling keeps its kind, the line of rank does not, and the printed lines say so', () => {
  const dig = fresh(1, 'dig', 2);
  const jackdaw = Run.addUnit(dig, 'seer');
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
  const seer = Run.addUnit(ga, 'seer'); seer.quirks = [];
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
  const s2 = Run.addUnit(r, 'seer'); s2.quirks = [];
  r.pending.study = { [s2.uid]: ['quick', 'fleet'] };
  assert.ok(Run.campRetrain(r, s2.uid));
  assert.ok(Run.studyChoices(r, s2.uid).length > 0);
});

test('the trader: Training a piece rolls its tutor choices again; the tutor teaches one lesson a piece a visit', () => {
  const ga = fresh(3, 'grandarmy', 2);
  ga.silver = 500; ga.screen = 'shop'; ga.pending = { units: [], relics: [], sold: [] };
  const col = Run.addUnit(ga, 'colonel');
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
  for (let seed = 1; seed <= 1600; seed++) {
    const r = fresh(seed, 'grandarmy', 2);
    Run.addUnit(r, 'seer');
    const re = r.army.filter(u => !Run.retrainWhy(r, u));
    if (re.length < 2) continue;
    r.lineup = [re[0].uid];
    r.rngState = Engine.hashOf(seed, 'drill selection');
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

test('an early victory offers Field Promotion within the three-way reward and grants one ability', () => {
  const run = fresh(41, 'grandarmy', 2);
  run.stats.wins = 1;
  run.lineup = Run.defaultFielded(run);
  const options = Run.battleRewardOptions(run, 'fight');
  // The base rules' reward economy: an ordinary victory develops the army (recruits and training, no relic card).
  assert.deepEqual(options.map(card => card.kind), ['unit', 'teach', 'unit']);
  const at = options.findIndex(card => card.fieldPromotion);
  assert.equal(at, 1);
  const card = options[at];
  assert.equal(card.fieldPromotion, true);
  // Under the classic rules the same card closes the classic three: a recruit, a relic, the promotion.
  const old = fresh(41, 'grandarmy', 2, ['classic']);
  old.stats.wins = 1; old.lineup = Run.defaultFielded(old);
  const classic = Run.battleRewardOptions(old, 'fight');
  assert.deepEqual(classic.map(c => c.kind), ['unit', 'relic', 'teach']);
  assert.equal(classic[2].fieldPromotion, true);
  const { uid, q } = card.choices[1];
  const soldier = run.army.find(u => u.uid === uid);
  const before = soldier.quirks.slice();
  const rank = soldier.type;
  run.screen = 'reward';
  run.pending = { options, mixedReward: true };
  assert.ok(Run.chooseReward(run, at, 1));
  assert.deepEqual(soldier.quirks, [...before, q]);
  assert.equal(soldier.type, rank);
  assert.equal(run.screen, 'map');
});

test('Quartermaster is an optional stop and resolves one saved offer without combat', () => {
  const run = fresh(41);
  let visit;
  for (let act = 2; act <= 5 && !visit; act++) {
    run.act = act;
    run.map = Run.generateMap(run);
    visit = run.map.rows.flat().find(n => n.kind === 'quartermaster');
  }
  assert.ok(visit);
  const parents = run.map.rows[visit.row - 1].filter(n => n.links.includes(visit.id));
  assert.ok(parents.length && parents.every(n => n.links.length > 1));
  run.screen = 'map';
  run.pos = parents[0].id;
  Run.enterNode(run, visit.id);
  const saved = Run.sanitize(JSON.parse(JSON.stringify(run)));
  assert.equal(saved.pending.quartermaster, true);
  assert.equal(saved.fight, null);
  assert.deepEqual(saved.pending.options.map(card => card.lane), ['recruit', 'drill', 'relic']);
  assert.ok(C.RECRUIT_ROOMS[saved.pending.room].roles.includes(saved.pending.options[0].type));
  const count = saved.army.length;
  assert.ok(Run.chooseReward(saved, 0));
  assert.equal(saved.army.length, count + 1);
  assert.equal(saved.screen, 'map');
  assert.deepEqual(Run.availableNodes(saved), visit.links);
  assert.equal(Run.chooseReward(saved, 0), null);
});

test('all three Specialist Patrols can appear at ordinary nodes with fixed, legal rosters', () => {
  for (const patrol of C.ENCOUNTERS.filter(e => e.patrol)) {
    const node = { kind: 'fight', id: 'patrol-test' };
    let found;
    for (let seed = 1; seed <= 80 && !found; seed++) {
      const run = fresh(seed, 'grandarmy', patrol.act);
      Run.setupFight(run, node);
      if (run.fight.name === patrol.name) found = run;
    }
    assert.ok(found, patrol.name);
    const host = Run.hostFor(found);
    for (const type of patrol.core.split(' ')) {
      assert.ok(host[type] >= patrol.core.split(' ').filter(t => t === type).length);
    }
    // The classic rules (combat {}): every horror in its own rows. The combat rules (the game's): the same roster, and
    // every horror in its rows but for its forward ranks (forwardDeploy: at most Engine.FORWARD_MAX movers, never a
    // runner, on the row before them).
    for (const combat of [{}, null]) {
      const larger = fresh(found.rngState0, 'grandarmy', patrol.act);
      if (combat) larger.combat = combat;
      Run.addUnit(larger, 'warlord');
      Run.setupFight(larger, node);
      assert.deepEqual(Run.hostFor(larger), host);
      assert.ok(Run.lockLineup(larger));
      const lg = larger.fight.game, out = lg.pieces.filter(p => p.owner === 'enemy' && !Engine.inZone(lg, 'enemy', p.r, p.c));
      assert.equal(!!lg.mods.enemy.forwardDeploy, !combat);
      if (combat) assert.equal(out.length, 0);
      else {
        assert.ok(out.length <= Engine.FORWARD_MAX);
        assert.ok(out.every(p => p.r === Engine.forwardRow(lg, 'enemy') && Engine.INFO[p.type].mover && !Engine.INFO[p.type].far), JSON.stringify(out.map(p => [p.type, p.r, p.c])));
      }
    }
  }
});
