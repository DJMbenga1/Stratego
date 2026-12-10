'use strict';
/* The relic audit (docs/ENGINE_REWORK.md section 9.7, docs/RELIC_AUDIT.md), part 5b: every relic the audit retired or
 * merged has left the game's relics; a save that held one is paid back (retired) or holds the relic it went into
 * (merged); no draw, event, link, accession or evolution names one; and each card that stays reads as the audit page
 * prints it. The verdicts are tools/relic-lab/audit.js, the Relic Lab's. */
const test = require('node:test');
const assert = require('node:assert/strict');
const Engine = require('../js/engine.js');
const C = require('../js/content.js');
const Run = require('../js/run.js');
global.self = global;
require('../tools/relic-lab/audit.js');
require('../tools/relic-lab/before.js');
const Lab = global.RelicLab;
const A = Lab.AUDIT;
const verdict = v => Object.entries(A).filter(e => e[1][0] === v).map(e => e[0]);

test('every verdict is in the game: kept and reworked relics stay, retired ones pay back, merged ones name what they went into', () => {
  for (const id of [...verdict('keep'), ...verdict('rework'), ...verdict('shelf')]) assert.ok(C.RELICS[id], id + ' stays');
  for (const id of verdict('retire')) {
    assert.equal(C.RELICS[id], undefined, id + ' retired');
    assert.ok(C.RETIRED_RELICS[id] && C.RETIRED_RELICS[id].price > 0 && C.RETIRED_RELICS[id].name, id + ' paid back at its price');
    assert.equal(C.RELIC_MERGES[id], undefined, id);
  }
  for (const id of verdict('merge')) {
    const into = A[id][2].into;
    assert.equal(C.RELICS[id], undefined, id + ' merged');
    assert.equal(C.RELIC_MERGES[id], into, id + ' into ' + into);
    assert.ok(C.RELICS[into], into + ' is a relic');
    assert.equal(C.RETIRED_RELICS[id], undefined, id);
  }
  // Every relic has a verdict, and each that left keeps its record as the audit found it.
  // The new relics of section 9.4 (Lab.NEW) are in the game too (phase 5c), each with the rarity the audit gave it.
  for (const id of Object.keys(C.RELICS)) assert.ok(A[id] || Lab.NEW[id], id + ' has a verdict');
  for (const [id, n] of Object.entries(Lab.NEW)) assert.equal(C.RELICS[id] && C.RELICS[id].rarity, n.rarity, id + ' is in the game');
  for (const id of [...verdict('retire'), ...verdict('merge')]) assert.ok(Lab.BEFORE[id] && Lab.BEFORE[id].name, id + ' recorded');
  assert.equal(Object.keys(C.RELIC_MERGES).length, verdict('merge').length);
});

test('a save that held them: a retired relic is paid back in silver, a merged one is held as the relic it went into, a copy each', () => {
  const run = Run.newRun({ seed: 4, start: 'grandarmy' });
  const before = run.silver;
  // Two merged into the Masonry Lens (the Hand Mirror) and the Bull's-eye Lantern (the Planchette), one retired.
  run.relics.push('psalm', 'psalm', 'telescope', 'hunting_ledger');
  const back = Run.sanitize(JSON.parse(JSON.stringify(run)));
  assert.equal(back.silver, before + C.RETIRED_RELICS.hunting_ledger.price);
  assert.equal(back.relics.filter(id => id === 'turned_eye').length, 2, 'two Mirrors, two Lenses');
  assert.ok(back.relics.includes('lantern'));
  for (const id of ['psalm', 'telescope', 'hunting_ledger']) assert.ok(!back.relics.includes(id), id);
  // A waiting reward that offered a merged relic offers the one it went into; one that offered a retired relic is gone.
  const r2 = Run.newRun({ seed: 5, start: 'grandarmy' });
  r2.screen = 'reward';
  r2.pending = { kind: 'fight', options: [{ kind: 'relic', id: 'deep_recon' }, { kind: 'relic', id: 'hunting_ledger' }, { kind: 'relic', id: 'lantern' }] };
  const back2 = Run.sanitize(JSON.parse(JSON.stringify(r2)));
  assert.deepEqual(back2.pending.options.map(o => o.id), ['prodding_rod', 'lantern']);
});

test('given now: a merged relic gives the one it went into, a retired one its price in silver', () => {
  const run = Run.newRun({ seed: 6, start: 'grandarmy' });
  const s0 = run.silver;
  assert.equal(Run.giveRelic(run, 'last_dispatch'), 'scout_report');
  assert.ok(run.relics.includes('scout_report') && !run.relics.includes('last_dispatch'));
  assert.equal(Run.giveRelic(run, 'hunting_ledger'), null);
  assert.equal(run.silver, s0 + C.RETIRED_RELICS.hunting_ledger.price);
  assert.ok(!run.relics.includes('hunting_ledger'));
});

test('nothing names a relic that left: the pools, the evolutions, the links and the register', () => {
  const gone = id => !C.RELICS[id] && (C.RETIRED_RELICS[id] || C.RELIC_MERGES[id]);
  for (const start of Object.keys(C.STARTS)) {
    const run = Run.newRun({ seed: 3, start, unlocks: 'all' });
    for (const act of [1, 3, 5]) { run.act = act; for (const id of Run.relicPool(run)) assert.ok(C.RELICS[id], start + ': ' + id); }
  }
  for (const [base, branches] of Object.entries(C.EVOLUTIONS)) {
    assert.ok(C.RELICS[base], 'evolution base ' + base);
    for (const b of branches) { assert.ok(C.RELICS[b], 'branch ' + b); assert.equal(C.RELICS[b].evolution, base, b); }
  }
  for (const [id, r] of Object.entries(C.RELICS)) {
    if (r.evolution) assert.ok(C.RELICS[r.evolution], id + ' evolves from a relic that stays');
    for (const k of ['with', 'against']) for (const x of (r.links && r.links[k]) || []) assert.ok(!gone(x), `${id} links ${x}`);
  }
  for (const [k, acc] of Object.entries(C.ACCESSIONS)) if (acc.family === 'relic') assert.ok(C.RELICS[acc.id], 'accession ' + k);
});

test('each card that stays reads as the audit page prints it, and its rarity is the audit\'s', () => {
  C.applyRevisions(Object.fromEntries(Engine.standardFlags().map(k => [k, 1])));
  const norm = t => String(t || '').replace(/\s+/g, ' ').trim();
  for (const id of verdict('rework')) {
    const m = A[id][2] || {};
    if (m.rule) continue;   // a new rule (part 5c): the old one plays until it is built
    if (m.text) assert.equal(norm(C.RELICS[id].text), norm(m.text), id);
    if (m.rarity) assert.equal(C.RELICS[id].rarity, m.rarity, id);
  }
});

test('the numbers the audit changed: three free draw-backs a Lantern, a Draft Wheel every second fall, the Letters twice a fight', () => {
  assert.equal(Engine.LANTERN_FREE, 3);
  assert.equal(Engine.lanternFree({ lanternBack: 1 }), 3);
  assert.equal(Engine.lanternFree({ lanternBack: 2 }), 6, 'a copy adds three');
  assert.match(C.RELICS.lantern.text, /first three each fight are free/);
  assert.match(C.RELICS.conscription.text, /^Every second piece of yours that falls/);
  assert.match(C.RELICS.counterintelligence.text, /^Twice a fight/);
  assert.match(C.RELICS.iron_foundry.text, /^For every two traps/);
});

test('a rule taken in by a merge fires under the relic that holds it: its name, its icon, and the relic holds it', () => {
  for (const [k, id] of Object.entries(C.MERGED_RULES)) {
    const R = C.RELICS[id];
    assert.ok(R, id);
    assert.ok(k in Object.assign({}, R.mods, R.run) || Engine.ACTIONS[k], `${id} holds ${k}`);
    assert.equal(C.RULE_ICON[k], R.icon, k + ' drawn as ' + id);
    assert.equal(C.RULE_NAMES[k], R.name, k + ' named as ' + id);
  }
  // No line a held rule prints names a relic that left: the rules text of every relic's mods, for both sides.
  const goneNames = Object.entries(Lab.BEFORE).filter(([id]) => !C.RELICS[id] && C.RELIC_MERGES[id]).map(([, r]) => r.name);
  const mods = {};
  for (const id of new Set(Object.values(C.MERGED_RULES))) Object.assign(mods, C.RELICS[id].mods);
  const lines = [];
  for (const side of ['player', 'enemy']) for (const t of Object.keys(Engine.INFO)) lines.push(...C.rules(side, t, { player: mods, enemy: mods }));
  lines.push(...C.doctrineLines(mods));
  for (const l of lines) for (const n of goneNames) assert.ok(!l.includes(n), `"${l}" names ${n}`);
});
