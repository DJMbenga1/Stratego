'use strict';
/* The revised relic catalog, batch I1 (docs/RELIC_CATALOG.md): the faction relics of the Grand Army's veterans (the
 * Colonel's Epaulettes, the Broken Colour-Staff, the Colonel's Will) and of the Kennel's pack (the Breeding Cage, the
 * Whelping Basket, the Alpha’s Studded Collar). Permanent soldiers only: a piece the fight made never counts and never learns. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { Engine, hand, mine, fired, fireOn } = require('./helpers/catalog.js');
const Run = require('../js/run.js');
const C = require('../js/content.js');

const BATCH = ['colonels_epaulettes', 'broken_standard', 'colonels_will', 'breeding_cage', 'endless_litter', 'alphas_death'];
const GRAND = ['colonels_epaulettes', 'broken_standard', 'colonels_will'], PACK = ['breeding_cage', 'endless_litter', 'alphas_death'];
const INFO = Engine.INFO;
function descent(relics, start, seed) {
  const run = Run.newRun({ seed: seed || 7, start: start || 'grandarmy', flags: ['group:catalog'] });
  run.act = 3;
  for (const id of relics || []) run.relics.push(id);
  return run;
}
// A fight's end as the run reads it (as batch G's tests build it): standing and down soldiers, down in the order they fell.
function ending(run, standing, down) {
  const pieces = [];
  standing.forEach((u, i) => pieces.push({ id: 'p' + i, owner: 'player', unit: u.uid, type: u.type, alive: true }));
  down.forEach((u, i) => pieces.push({ id: 'd' + i, owner: 'player', unit: u.uid, type: u.type, alive: false }));
  run.fight = { down: down.map((u, i) => 'd' + i), fellUnits: down.map(u => u.uid) };
  return { pieces, memo: { player: {} } };
}
const movers = run => run.army.filter(u => INFO[u.type].mover);
const summary = () => ({ quirks: [] });
// Abilities a soldier of each of these roles can learn (the earnable ones, common first).
const fitting = (run, ...types) => C.earnableFor(run.flags, run.startId).filter(q => types.every(t => C.QUIRKS[q].fits(t)) && !C.QUIRKS[q].curse);

test('batch I1: every relic has its flag, icon, stack line and mod defaults, and is dealt only to its expedition with its flag', () => {
  for (const id of BATCH) {
    const R = C.RELICS[id];
    assert.ok(R && R.flag && Engine.XFLAGS[R.flag].group === 'catalog', id);
    assert.equal(Engine.CATALOG_RELICS[id], R.flag);
    assert.ok(R.icon && R.icon !== 'r_unknown' && typeof R.stack.line(2) === 'string', id);
    for (const k of Object.keys(R.mods || {})) assert.equal(typeof Engine.MOD_DEFAULTS[k], 'number', id + ' ' + k);
    assert.ok(!/(once|twice|three times) (a|per) fight/i.test(R.text), id);
  }
  const ga = Run.relicPool(descent([])), kennel = Run.relicPool(descent([], 'kennel'));
  for (const id of GRAND) assert.ok(ga.indexOf(id) >= 0 && kennel.indexOf(id) < 0, id);
  for (const id of PACK) assert.ok(kennel.indexOf(id) >= 0 && ga.indexOf(id) < 0, id);
  // Under the classic rules none is dealt; in the base game each waits for its own flag (named off, it is not dealt).
  assert.deepEqual(Run.relicPool(Run.newRun({ seed: 3, start: 'kennel', flags: ['classic'] })).filter(id => BATCH.indexOf(id) >= 0), [], 'the classic rules: none dealt');
  for (const id of BATCH) {
    const off = descent([], C.RELICS[id].party);
    Run.setFlags(off, ['-' + C.RELICS[id].flag]);
    assert.ok(Run.relicPool(off).indexOf(id) < 0, id + ' is not dealt with its own flag off');
  }
});

/* ---------- The Grand Army ---------- */
// The milestones are the 5th, 15th and 25th kill (owner, 8 Dec 2026); the Epaulettes bring each two kills earlier a copy.
test('The Colonel’s Epaulettes: each milestone two kills earlier (two copies, four), never before the 1st, and none comes twice', () => {
  const run = descent(['colonels_epaulettes']);
  const u = movers(run)[0], s = summary();
  u.quirks = [];
  u.kills = 3;
  Run.veteranMilestones(run, u, 0, s);
  assert.equal(s.quirks.length, 1, 'the 3rd kill teaches the common');
  assert.equal(C.QUIRKS[s.quirks[0].quirk].tier || 1, 1);
  assert.equal(u.dev.vet, 1);
  u.kills = 12;
  Run.veteranMilestones(run, u, 3, s);
  assert.equal(s.quirks.length, 1, 'nothing at the 12th, and the 3rd is not taught again');
  u.kills = 13;
  Run.veteranMilestones(run, u, 12, s);
  assert.equal(s.quirks.length, 2, 'the 13th teaches the uncommon');
  // The relic lost (eaten, sold): the milestones passed stay passed.
  run.relics = run.relics.filter(id => id !== 'colonels_epaulettes');
  u.kills = 15;
  Run.veteranMilestones(run, u, 13, s);
  assert.equal(s.quirks.length, 2, 'the 15th is the milestone already taken at the 13th');
  // Two copies: 4 kills earlier; a soldier past a milestone when it took them is not taught it again.
  const two = descent(['colonels_epaulettes', 'colonels_epaulettes']);
  const v = movers(two)[1], t = summary();
  v.quirks = [];
  v.kills = 11;
  Run.veteranMilestones(two, v, 5, t);
  assert.deepEqual(t.quirks.map(x => C.QUIRKS[x.quirk].tier || 1), [2], 'the 5th was passed before; the 11th is the uncommon');
  const one = descent(['colonels_epaulettes', 'colonels_epaulettes']), o = movers(one)[0], ot = summary();
  o.quirks = [];
  o.kills = 1;
  Run.veteranMilestones(one, o, 0, ot);
  assert.equal(ot.quirks.length, 1, 'two copies: the common at the 1st');
  // Without the relic, the Veterans' milestones are the 5th, 15th and 25th, and nothing is written on the soldier.
  const plain = descent([]), w = movers(plain)[0], p = summary();
  w.kills = 4;
  Run.veteranMilestones(plain, w, 0, p);
  assert.equal(p.quirks.length, 0, 'no milestone before the 5th without the relic');
  w.kills = 5;
  Run.veteranMilestones(plain, w, 4, p);
  assert.equal(p.quirks.length, 1);
  assert.equal(w.dev && w.dev.vet, undefined);
  w.kills = 13;
  Run.veteranMilestones(plain, w, 5, p);
  assert.equal(p.quirks.length, 1, 'no milestone at the 13th without the relic');
});

test('The Colonel’s Will: a milestone’s ability is learned by another soldier (the one holding fewest), a copy each, and teaches no one else', () => {
  const run = descent(['colonels_will']);
  const [vet, a, b] = movers(run);
  for (const u of run.army) u.quirks = [];
  a.quirks = ['steady'];
  vet.kills = 5;
  const s = summary();
  Run.veteranMilestones(run, vet, 4, s);
  const q = s.quirks[0].quirk;
  const heirs = s.quirks.filter(x => x.by === 'colonelsWill');
  assert.equal(heirs.length, 1);
  assert.equal(heirs[0].quirk, q);
  const heir = run.army.find(u => u !== vet && u.quirks.indexOf(q) >= 0);
  assert.ok(heir && heir !== a, 'the soldier holding fewest abilities');
  assert.equal(s.quirks.length, 2, 'the copy taught no third soldier');
  // Two copies: two other soldiers.
  const two = descent(['colonels_will', 'colonels_will']);
  for (const u of two.army) u.quirks = [];
  const v2 = movers(two)[0], t = summary();
  v2.kills = 5;
  Run.veteranMilestones(two, v2, 4, t);
  const by = t.quirks.filter(x => x.by === 'colonelsWill');
  assert.equal(by.length, 2);
  assert.notEqual(by[0].name + by[0].type, '');
  assert.equal(new Set(two.army.filter(u => u !== v2 && u.quirks.length).map(u => u.uid)).size, 2);
  // No milestone, no lesson; and a lesson the Half-Signed Will gives is never a milestone.
  const none = summary();
  Run.veteranMilestones(run, a, 0, none);
  assert.equal(none.quirks.length, 0);
});

test('The Broken Colour-Staff: the first veteran down each floor leaves two abilities, a card each among the soldiers that fought and stand', () => {
  const run = descent(['broken_standard']);
  const [vet, a, b, out] = movers(run);
  const qs = fitting(run, vet.type, a.type, b.type).slice(0, 3);
  assert.equal(qs.length, 3);
  vet.quirks = qs.slice();
  vet.kills = 5;
  a.quirks = []; b.quirks = []; out.quirks = [];
  Run.catalogDevelop(run, ending(run, [a, b], [vet]), true, summary());
  const cards = (run.catalogQueue || []).filter(c => c.title === 'The Broken Colour-Staff');
  assert.equal(cards.length, 2, 'two abilities, a card each');
  const offered = cards.map(c => c.options[0].choices[0].q);
  assert.equal(new Set(offered).size, 2);
  for (const c of cards) {
    assert.ok(c.pass, 'a lesson may be passed');
    for (const ch of c.options[0].choices) assert.ok([a.uid, b.uid].indexOf(ch.uid) >= 0, 'only a soldier that fought and stands');
    assert.ok(qs.indexOf(c.options[0].choices[0].q) >= 0);
  }
  assert.deepEqual(vet.quirks, qs, 'the veteran keeps its own');
  // Once a floor: another won fight on this floor gives nothing; the next floor gives again.
  run.catalogQueue = [];
  Run.catalogDevelop(run, ending(run, [a, b], [vet]), true, summary());
  assert.equal((run.catalogQueue || []).length, 0);
  run.act = 4;
  Run.catalogDevelop(run, ending(run, [a, b], [vet]), true, summary());
  assert.equal(run.catalogQueue.length, 2);
  // Not a veteran (four kills), a lost fight, or nothing it could leave: nothing, and the floor's turn is not spent.
  const r2 = descent(['broken_standard']);
  const [n1, h1] = movers(r2);
  n1.quirks = fitting(r2, n1.type, h1.type).slice(0, 2);
  n1.kills = 4;
  Run.catalogDevelop(r2, ending(r2, [h1], [n1]), true, summary());
  assert.equal((r2.catalogQueue || []).length, 0, 'not a veteran');
  n1.kills = 5;
  Run.catalogDevelop(r2, ending(r2, [h1], [n1]), false, summary());
  assert.equal((r2.catalogQueue || []).length, 0, 'a lost fight');
  Run.catalogDevelop(r2, ending(r2, [h1], [n1]), true, summary());
  assert.equal(r2.catalogQueue.length, 2, 'the floor’s turn was still there');
  // Two copies: two veterans on one floor.
  const r3 = descent(['broken_standard', 'broken_standard']);
  const [x, y, z] = movers(r3);
  x.quirks = fitting(r3, x.type, z.type).slice(0, 2); y.quirks = fitting(r3, y.type, z.type).slice(2, 4); z.quirks = [];
  x.kills = 6; y.kills = 5;
  Run.catalogDevelop(r3, ending(r3, [z], [x, y]), true, summary());
  assert.equal(r3.catalogQueue.length, 4);
});

/* ---------- The Kennel ---------- */
const kennelMods = extra => ({ player: Object.assign({ pack: ['warlord', 'runner', 'martyr'] }, extra || {}) });
// Three of yours attack three captains and fall, one a turn; a major stays at the back.
const dogs = (type, unit) => [[type || 'runner', 4, 0, { unit: unit === null ? null : 'u1' }], [type || 'runner', 4, 2, { unit: unit === null ? null : 'u2' }],
  [type || 'runner', 4, 5, { unit: unit === null ? null : 'u3' }], ['banner', 5, 5], ['major', 5, 0]];
const captains = () => [['captain', 3, 0], ['captain', 3, 2], ['captain', 3, 5], ['banner', 0, 0]];
const threeFall = s => [['p0', 0], ['p1', 2], ['p2', 5]].map(([id, c]) => mine(s, id, 3, c));

test('The Breeding Cage: the third dog of yours to fall brings a Terrier, shown, for the fight; the horrors’ view holds no count', () => {
  const s = hand(dogs(), captains(), kennelMods({ breedingCage: 1 }));
  const evs = threeFall(s);
  assert.equal(fired(evs[0], 'breedingCage').length + fired(evs[1], 'breedingCage').length, 0, 'not before the third');
  const e = fired(evs[2], 'breedingCage')[0];
  assert.ok(e && e.data.kind === 'terrier');
  const t = Engine.byId(s, e.ids[0]);
  assert.ok(t && t.alive && t.revealed && t.temp && !t.unit && t.owner === 'player' && t.type === 'runner');
  assert.ok(!('breedingCage' in Engine.viewFor(s, 'enemy').memo.player), 'the count is yours');
  assert.match(C.FIRED.breedingCage(e, 'player'), /Terrier/);
  // The Terrier it brought never counts; a dog raised and fallen again counts once.
  fireOn(s, 'killed', { side: 'enemy', piece: Object.assign(t, { alive: false }) });
  fireOn(s, 'killed', { side: 'enemy', piece: Engine.byId(s, 'p0') });
  assert.equal(s.memo.player.breedingCage.ids.length, 3);
});

test('The Breeding Cage: copies, a piece the fight made, a soldier that is no dog, the Door, and no flag', () => {
  // One copy: six dogs bring one Terrier; two copies bring two.
  const six = k => {
    const s = hand(dogs().concat([['runner', 5, 1, { unit: 'u4' }], ['runner', 5, 2, { unit: 'u5' }], ['runner', 5, 3, { unit: 'u6' }]]),
      captains().concat([['captain', 2, 2], ['captain', 1, 0], ['captain', 1, 5]]), kennelMods({ breedingCage: k }));
    let n = 0;
    for (const id of ['p0', 'p1', 'p2', 'p5', 'p6', 'p7']) {
      const p = Engine.byId(s, id);
      p.alive = false;
      n += fired(fireOn(s, 'killed', { side: 'enemy', piece: p }), 'breedingCage').length;
    }
    return n;
  };
  assert.equal(six(1), 1);
  assert.equal(six(2), 2);
  // Pieces with no unit (a copy, a piece the fight made) and soldiers that are no dog never count.
  const temp = hand(dogs('runner', null), captains(), kennelMods({ breedingCage: 1 }));
  assert.equal(threeFall(temp).reduce((n, ev) => n + fired(ev, 'breedingCage').length, 0), 0);
  const majors = hand(dogs('major'), captains(), kennelMods({ breedingCage: 1 }));
  assert.equal(threeFall(majors).reduce((n, ev) => n + fired(ev, 'breedingCage').length, 0), 0);
  // The Barracks Door shuts the Terrier out; with no relic (or no pack) nothing comes.
  const door = hand(dogs(), captains(), kennelMods({ breedingCage: 1, doorThatCloses: 1 }));
  assert.equal(threeFall(door).reduce((n, ev) => n + fired(ev, 'breedingCage').length, 0), 0);
  assert.equal(door.pieces.filter(p => p.temp).length, 0);
  const none = hand(dogs(), captains(), kennelMods({}));
  assert.equal(threeFall(none).reduce((n, ev) => n + fired(ev, 'breedingCage').length, 0), 0);
  assert.equal(none.pieces.length, 9, 'no piece added');
});

test('The Whelping Basket: a won fight with three dogs standing adds a Terrier for good, a copy each; never under the Regimental History’s Last Page', () => {
  const run = descent(['endless_litter'], 'kennel');
  const isDog = u => C.STARTS.kennel.animals.indexOf(u.type) >= 0;
  const pack = run.army.filter(isDog), men = run.army.filter(u => !isDog(u) && INFO[u.type].mover);
  assert.ok(pack.length >= 3);
  const n0 = run.army.length;
  Run.catalogDevelop(run, ending(run, pack.slice(0, 2).concat(men), []), true, summary());
  assert.equal(run.army.length, n0, 'two dogs standing');
  Run.catalogDevelop(run, ending(run, pack.slice(0, 3), []), false, summary());
  assert.equal(run.army.length, n0, 'a lost fight');
  const s = summary();
  Run.catalogDevelop(run, ending(run, pack.slice(0, 3), []), true, s);
  assert.equal(run.army.length, n0 + 1);
  assert.equal(run.army[run.army.length - 1].type, 'runner');
  assert.ok(s.catalog.some(x => x.relic === 'endless_litter'));
  const two = descent(['endless_litter', 'endless_litter'], 'kennel'), m0 = two.army.length;
  Run.catalogDevelop(two, ending(two, two.army.filter(isDog).slice(0, 3), []), true, summary());
  assert.equal(two.army.length, m0 + 2);
  const last = descent(['endless_litter', 'last_page'], 'kennel'), l0 = last.army.length;
  last.lastPage = true;   // as taking it marks the descent (js/run.js taken)
  Run.catalogDevelop(last, ending(last, last.army.filter(isDog).slice(0, 3), []), true, summary());
  assert.equal(last.army.length, l0, 'no soldier joins under the Regimental History’s Last Page');
});

test('The Alpha’s Studded Collar: the highest dog down as a won fight ends teaches each other dog standing one of its abilities, once a floor', () => {
  const run = descent(['alphas_death'], 'kennel');
  const alpha = run.army.find(u => u.type === 'warlord'), pups = run.army.filter(u => u.type === 'runner'), man = run.army.find(u => u.type === 'major');
  const qs = fitting(run, 'warlord', 'runner').slice(0, 3);
  alpha.quirks = qs.slice();
  for (const u of pups) u.quirks = [];
  man.quirks = [];
  const s = summary();
  Run.catalogDevelop(run, ending(run, pups.concat([man]), [alpha]), true, s);
  for (const u of pups) {
    assert.equal(u.quirks.length, 1, 'one ability each');
    assert.ok(qs.indexOf(u.quirks[0]) >= 0, 'one of the alpha’s');
  }
  assert.equal(man.quirks.length, 0, 'only dogs');
  assert.deepEqual(alpha.quirks, qs, 'the alpha keeps its own');
  assert.equal(s.quirks.filter(x => x.by === 'alphasDeath').length, pups.length);
  // Once a floor.
  Run.catalogDevelop(run, ending(run, pups, [alpha]), true, summary());
  assert.ok(pups.every(u => u.quirks.length === 1));
  // A dog below the highest down is no alpha: the Mastiff stands.
  const r2 = descent(['alphas_death'], 'kennel');
  const a2 = r2.army.find(u => u.type === 'warlord'), p2 = r2.army.filter(u => u.type === 'runner');
  p2[0].quirks = fitting(r2, 'runner').slice(0, 2);
  for (const u of p2.slice(1)) u.quirks = [];
  Run.catalogDevelop(r2, ending(r2, [a2].concat(p2.slice(1)), [p2[0]]), true, summary());
  assert.ok(p2.slice(1).every(u => u.quirks.length === 0));
  // With the Mastiff not fielded, the highest dog fielded is the alpha.
  Run.catalogDevelop(r2, ending(r2, p2.slice(1), [p2[0]]), true, summary());
  assert.ok(p2.slice(1).every(u => u.quirks.length === 1));
  // A lost fight, or no flag: nothing.
  const r3 = descent(['alphas_death'], 'kennel'), a3 = r3.army.find(u => u.type === 'warlord'), p3 = r3.army.filter(u => u.type === 'runner');
  a3.quirks = qs.slice(); for (const u of p3) u.quirks = [];
  Run.catalogDevelop(r3, ending(r3, p3, [a3]), false, summary());
  assert.ok(p3.every(u => u.quirks.length === 0));
});

test('batch I1: with the flags off, a held relic does nothing', () => {
  // The classic rules, and the base game with only these relics' own flags named off.
  for (const flags of [['classic'], GRAND.concat(PACK).map(id => '-' + C.RELICS[id].flag)]) offOnce(flags);
});
function offOnce(flags) {
  const ga = Run.newRun({ seed: 7, start: 'grandarmy', flags });
  ga.act = 3;
  ga.relics.push(...GRAND);
  const [vet, a] = movers(ga);
  vet.quirks = fitting(ga, vet.type, a.type).slice(0, 2);
  a.quirks = [];
  vet.kills = 3;
  const s = summary();
  Run.veteranMilestones(ga, vet, 0, s);
  assert.equal(s.quirks.length, 0, 'no Epaulettes');
  vet.kills = 5;
  Run.veteranMilestones(ga, vet, 3, s);
  assert.equal(s.quirks.filter(x => x.by === 'colonelsWill').length, 0, 'no Will');
  Run.catalogDevelop(ga, ending(ga, [a], [vet]), true, summary());
  assert.equal((ga.catalogQueue || []).length, 0, 'no Standard');
  const k = Run.newRun({ seed: 7, start: 'kennel', flags });
  k.relics.push(...PACK);
  const n0 = k.army.length, alpha = k.army.find(u => u.type === 'warlord'), pups = k.army.filter(u => u.type === 'runner');
  alpha.quirks = fitting(k, 'warlord', 'runner').slice(0, 2);
  for (const u of pups) u.quirks = [];
  Run.catalogDevelop(k, ending(k, pups, [alpha]), true, summary());
  assert.equal(k.army.length, n0, 'no Basket');
  assert.ok(pups.every(u => u.quirks.length === 0), 'no Alpha');
  assert.equal(Run.effects(k).mods.breedingCage, undefined, 'no Cage');
}
