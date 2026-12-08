'use strict';
/* The accessions, batch E (docs/ACCESSIONS.md 4): the rooms of the three expeditions that had none (Terror 1), and each
 * expedition's gilt badges with a page of its own lore (Terror 5). The variants (Terror 3) are test/variants.test.js. */
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../js/content.js');
const Run = require('../js/run.js');
const { INFO } = require('../js/engine.js');
const ICONS = (() => { const root = { FD: {} }; new Function('self', require('fs').readFileSync(require('path').join(__dirname, '../js/art-icons.js'), 'utf8').replace(/\}\)\(typeof self[^)]*\);\s*$/, '})(self);'))(root); return root.FD.SpriteData; })();

const open = (start, seed = 5) => Run.newRun({ seed, start, unlocks: 'all' });
const inRoom = (run, id) => { run.pending = { id, outcome: null }; run.screen = 'event'; return Run.eventOptions(run); };
const EVENTS = { grandarmy: 'regimentalReunion', burglars: 'lockedCase', works: 'seizedBoiler' };

test('the three rooms: each its own expedition’s, sealed until its Terror 1 seal', () => {
  for (const [party, id] of Object.entries(EVENTS)) {
    const e = C.EVENTS.find(x => x.id === id);
    assert.ok(e && e.title && e.text, id);
    assert.equal(e.unlock, 'event:' + id);
    assert.ok(C.ACCESSIONS['event:' + id].done({ ['seal:' + party]: 1 }));
    assert.ok(Run.eventPool(open(party)).some(x => x.id === id), id + ' in its expedition’s pool');
    assert.ok(!Run.eventPool(Run.newRun({ seed: 5, start: party })).some(x => x.id === id), id + ' sealed');
    for (const other of Object.keys(EVENTS)) if (other !== party) assert.ok(!Run.eventPool(open(other)).some(x => x.id === id), id + ' never ' + other + '’s');
  }
});

test('the Regimental Reunion: the newest soldier learns an ability a veteran knows, for 6 sanity', () => {
  const run = open('grandarmy', 11);
  const newest = run.army.filter(u => INFO[u.type].mover).slice(-1)[0];
  const teacher = run.army.find(u => u !== newest && INFO[u.type].mover);
  const q = C.earnableFor(run.flags, run.startId).find(id => !(newest.quirks || []).includes(id) && C.QUIRKS[id].tier === 1 && !C.QUIRKS[id].only);
  teacher.quirks.push(q);
  const opts = inRoom(run, 'regimentalReunion');
  assert.ok(opts[0].ok, 'a veteran can teach');
  const before = run.sanity, had = run.army.map(u => u.quirks.slice());
  const said = Run.eventChoose(run, 0);
  assert.equal(run.sanity, before - 6);
  const learned = run.army.filter((u, i) => u.quirks.length === had[i].length + 1);
  assert.equal(learned.length, 1, 'one soldier learned');
  const got = learned[0].quirks[learned[0].quirks.length - 1];
  assert.ok(run.army.some(u => u !== learned[0] && u.quirks.includes(got)), 'an ability a veteran knows');
  assert.match(said, /learns/);
  // With nothing to teach, the old soldier cannot.
  const bare = open('grandarmy', 11);
  for (const u of bare.army) u.quirks = [];
  assert.equal(inRoom(bare, 'regimentalReunion')[0].ok, false);
  assert.equal(inRoom(bare, 'regimentalReunion')[1].ok, true, 'the toast is always open');
});

test('the Locked Reading Case: 30 silver lifts one of two rites into the book', () => {
  const run = open('burglars', 3);
  run.silver = 100;
  const opts = inRoom(run, 'lockedCase');
  assert.equal(opts.length, 3, 'two rites and the glass left whole');
  assert.ok(opts.slice(0, 2).every(o => o.ok && /^Lift /.test(o.label)));
  const before = run.ritebook.length;
  Run.eventChoose(run, 0);
  assert.equal(run.silver, 70);
  assert.equal(run.ritebook.length, before + 1);
  const poor = open('burglars', 3);
  poor.silver = 10;
  assert.ok(inRoom(poor, 'lockedCase').slice(0, 2).every(o => !o.ok), 'not without the silver');
});

test('the Seized Boiler: parts bought with sanity', () => {
  const run = open('works', 4), parts = run.parts || 0, s = run.sanity;
  inRoom(run, 'seizedBoiler');
  Run.eventChoose(run, 1);
  assert.equal(run.parts, parts + 7);
  assert.equal(run.sanity, s - 10);
  const small = open('works', 4), p2 = small.parts || 0;
  inRoom(small, 'seizedBoiler');
  Run.eventChoose(small, 0);
  assert.equal(small.parts, p2 + 3);
});

test('the gilt badges: each expedition’s page of lore, shelved only for it, sealed with its badges', () => {
  for (const party of C.SEAL_PARTIES) {
    const id = C.GILT_LORE[party], L = C.LORE[id];
    assert.ok(L && L.party === party && L.unlock === 'gilt:' + party, id);
    assert.equal(C.accessionRecord(C.ACCESSIONS['gilt:' + party]), L);
    assert.ok(L.stack.line(3), id + ' declares its copies');
    assert.ok(ICONS[L.icon], L.icon);
  }
  const drawn = run => { const out = new Set(); for (let i = 0; i < 400; i++) { run.pos = i; const c = Run.readingDraw(run, 'lore', i); if (c) out.add(c.id); } return out; };
  const dig = drawn(open('dig'));
  assert.ok(dig.has('siteNotebook'), 'its own page is shelved');
  for (const id of dig) assert.ok(!C.LORE[id].party || C.LORE[id].party === 'dig', id + ' is not the Dig’s');
  assert.ok(!drawn(Run.newRun({ seed: 5, start: 'dig' })).has('siteNotebook'), 'sealed');
  // The Tide Tables need a raising: never shelved for the Hollow Choir, whose dead rise of themselves.
  assert.ok(drawn(open('order')).has('tideTables'));
  assert.ok(!drawn(Run.newRun({ seed: 5, start: 'order', variant: true, unlocks: 'all' })).has('tideTables'));
});

test('the expeditions’ pages pay as printed', () => {
  // The Tide Tables: raising 2 sanity cheaper a copy, never under 1.
  const order = open('order');
  const base = Run.raiseCost(order);
  order.lore = { tideTables: 1 };
  assert.equal(Run.raiseCost(order), base - 2);
  order.lore = { tideTables: 99 };
  assert.equal(Run.raiseCost(order), 1);
  // Dr. Fenwick's Casebook: one more case file each fight.
  const files = lore => {
    const run = open('asylum', 7);
    run.lore = lore;
    run.newFloor = false;
    const node = Run.nodeById(run, Run.availableNodes(run)[0]);
    node.kind = 'fight';
    Run.enterNode(run, node.id);
    Run.lockLineup(run);
    const m = run.fight.game.mods.player;
    return Math.min(3, m.caseFiles || 0) + (m.extraCaseFiles || 0);
  };
  assert.equal(files({ fenwickCasebook: 2 }), files({}) + 2);
});
