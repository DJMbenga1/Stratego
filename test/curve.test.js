'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const Engine = require('../js/engine.js');
const C = require('../js/content.js');
const Run = require('../js/run.js');

test('ordinary templates grow by floor and fit their boards at every Terror', () => {
  const ranges = [[5, 7], [7, 9], [9, 11], [11, 13], [12, 14], [13, 15]];
  for (const [kind, rooms] of [['fight', C.ENCOUNTERS], ['elite', C.ELITES]]) {
    for (const room of rooms) for (const roll of [0, 0.5, 0.99]) {
      const cap = Run.capacity(room.act);
      const plain = C.enemyArmy(room.act, kind, room, () => roll, cap);
      const swell = C.enemyArmy(room.act, kind, room, () => roll, cap, true);
      const [low, high] = ranges[room.act - 1];
      if (kind === 'fight') assert.ok(Engine.armySize(plain) - 1 >= low && Engine.armySize(plain) - 1 <= high);
      assert.ok(Engine.armySize(swell) <= cap);
      assert.notDeepEqual(swell, plain);
      assert.equal(swell.banner, 1);
      assert.ok(Object.keys(swell).every(t => Engine.INFO[t]), room.name);
    }
  }
});

test('masters keep their signature pieces through ordeal relief and Terror', () => {
  for (const [id, boss] of Object.entries(C.BOSSES)) {
    if (!boss.keep) continue;
    for (const terror of [0, 4]) {
      const run = Run.newRun({ seed: 5, terror });
      run.act = boss.act;
      run.bosses[boss.act] = id;
      Run.setupFight(run, { id: 'test', kind: 'boss' });
      for (const t of boss.keep) assert.equal(run.fight.host.army[t], boss.army()[t], `${id} ${t} Terror ${terror}`);
      assert.ok(Engine.armySize(run.fight.host.army) <= Run.capacity(boss.act));
    }
  }
});

test('a legacy lineup save keeps its current host and freezes it through lineup edits', () => {
  const run = Run.newRun({ seed: 5 });
  Run.setupFight(run, { id: 'test', kind: 'fight' });
  run.version = 13;
  run.fight.host = { kind: 'fight', act: 1, seed: 7, base: { banner: 1, sapper: 1 }, steps: [{ add: 'runner' }] };
  Run.sanitize(run);
  const expected = { banner: 1, sapper: 1, runner: 1, assassin: 1 };
  assert.equal(run.version, Run.VERSION);
  assert.deepEqual(Run.hostFor(run), expected);
  assert.ok(Run.benchRemove(run, run.fight.lineup[0]));
  assert.deepEqual(Run.hostFor(Run.sanitize(JSON.parse(JSON.stringify(run)))), expected);
});
