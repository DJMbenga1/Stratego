'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const Engine = require('../js/engine.js');
const AI = require('../js/ai.js');
const C = require('../js/content.js');
const Run = require('../js/run.js');
const { autoplay } = require('./autoplay.js');

test('maps: every node reachable, boss at the end', () => {
  for (let seed = 1; seed < 30; seed++) {
    const run = Run.newRun({ seed });
    const rows = run.map.rows;
    assert.equal(rows[rows.length - 1][0].kind, 'boss');
    const reach = new Set(rows[0].map(n => n.id));
    for (const row of rows) for (const n of row) if (reach.has(n.id)) n.links.forEach(l => reach.add(l));
    for (const row of rows) for (const n of row) assert.ok(reach.has(n.id), 'unreachable node ' + n.id);
    assert.ok(rows[4].some(n => n.kind === 'camp'));
  }
});

test('enemy armies fit the board and always have a Shoggoth and an Idol', () => {
  const rng = Engine.makeRng(5);
  for (const act of [1, 2, 3]) for (const kind of ['fight', 'elite']) for (let i = 0; i < 30; i++) {
    const cap = Run.capacity(act);
    const enc = C.ENCOUNTERS.find(e => e.act === act);
    const army = C.enemyArmy(act, kind, enc, rng, cap);
    assert.ok(Engine.armySize(army) <= cap);
    assert.equal(army.banner, 1);
    assert.ok(army.warlord >= 1);
  }
});

test('full runs play to the end without errors', () => {
  const outcomes = { victory: 0, madness: 0, boss: 0, army: 0 };
  for (let seed = 1; seed <= 25; seed++) {
    const { run, steps } = autoplay(seed * 7919, { start: ['miskatonic', 'silver_key', 'kingsport'][seed % 3] });
    assert.equal(run.screen, 'over', 'run did not finish in ' + steps + ' steps');
    outcomes[run.over.reason]++;
  }
  assert.ok(Object.values(outcomes).reduce((a, b) => a + b) === 25);
});

