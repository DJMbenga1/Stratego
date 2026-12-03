'use strict';
/* The host curve (docs/TERRORS.md 3.2a) and the masters' kept pieces. */
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../js/content.js');
const Run = require('../js/run.js');

test('the host curve never falls by floor', () => {
  for (const k of ['fight', 'elite', 'boss']) {
    for (let i = 1; i < C.SCALE_S[k].length; i++) {
      assert.ok(C.SCALE_S[k][i] >= C.SCALE_S[k][i - 1], `${k} scale ${i}`);
      assert.ok(C.OVER_S[k][i] >= C.OVER_S[k][i - 1], `${k} over ${i}`);
    }
  }
});

test('a master keeps the pieces its army names, through the host build', () => {
  for (const [id, b] of Object.entries(C.BOSSES)) {
    if (!b.keep) continue;
    const printed = b.army();
    for (const t of b.keep) assert.ok(printed[t] > 0, `${id} ${t}`);
    for (const terror of [0, 4]) {
      const run = Run.newRun({ seed: 5, terror });
      const host = Run.hostList(run, 'boss', b.act, 77, null, printed, [], id);
      for (const t of b.keep) assert.equal(host.base[t], printed[t], `${id} ${t} terror ${terror}`);
    }
  }
});

test('a raised master host on floors III to V meets the budget, or the board or the minimum binds', () => {
  for (const act of [3, 4, 5]) {
    const run = Run.newRun({ seed: 11, terror: 4, start: 'grandarmy' });
    run.act = act;
    run.newFloor = false;
    run.map = Run.generateMap(run);
    run.screen = 'map';
    run.pos = run.map.rows.at(-2)[0].id;
    Run.enterNode(run, run.map.rows.at(-1)[0].id);
    Run.lockLineup(run);
    const b = Run.hostBudget(run);
    assert.ok(b.bound === 'squares' || b.bound === 'min' || b.bound === 'copy' || b.met >= 0.9 * b.H, `floor ${act} ${b.bound}`);
  }
});
