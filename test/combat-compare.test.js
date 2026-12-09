'use strict';
/* The playtest bot's combat-rules telemetry and comparison tools (tools/playbot/sim.js t.cmb, compare.js,
 * compare-report.js, batch.js --classic; docs/combat-results/REPORT.md). Quick fights with the basic bot. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const { playFloorFight } = require('../tools/playbot/sim.js');
const { playJob, keyOf } = require('../tools/playbot/compare.js');
const Players = require('../tools/playbot/players.js');

const sideSum = (c, k) => c.side.player[k] + c.side.enemy[k];

test('under the classic rules the record holds no combat rule and one move a turn', () => {
  // The classic combat rules (combat: {}) and the classic flags: the base rules' grants would give a turn extra moves.
  const t = playFloorFight(3, 2, 'basic', { start: 'grandarmy', combat: {}, flags: ['classic'] }, 'elite');
  const c = t.cmb;
  assert.deepEqual(c.rules, []);
  assert.equal(c.condition, null);
  assert.equal(c.cap, 400);
  for (const sd of ['player', 'enemy']) {
    assert.equal(c.side[sd].second, 0);
    for (const a of ['endTurn', 'decline', 'probe', 'swap']) assert.ok(!c.side[sd].actions[a], sd + ' ' + a);
    assert.equal(c.side[sd].supported, 0);
    // The grand army's basic bot holds no extra move here: every turn is one move.
    assert.deepEqual(Object.keys(c.side[sd].movesPerTurn).filter(k => k !== '1' && k !== '0'), []);
  }
  assert.equal(c.forward, 0);
  assert.equal(c.pressure.max, 0);
  assert.ok(c.plies >= sideSum(c, 'decisions'));
  // The moves a turn add up to the moves made (attacks and quiet moves).
  const moves = sd => Object.entries(c.side[sd].movesPerTurn).reduce((a, [k, v]) => a + k * v, 0);
  assert.equal(sideSum(c, 'attacks') + sideSum(c, 'quiet'), moves('player') + moves('enemy'));
  assert.equal(c.side.player.attacks, t.attacks.length);
  assert.equal(c.side.enemy.attacks, t.enemyAttacks);
  assert.equal(c.sanityAfter, t.sanityAfter);
  assert.ok(c.hms.length === c.side.enemy.decisions || c.hms.length >= c.side.enemy.decisions);
  assert.equal(c.hms.length, c.hcpu.length);
});

test('under the combat rules the record counts second actions and the rules held', () => {
  const t = playFloorFight(3, 2, 'basic', { start: 'grandarmy' }, 'elite');
  const c = t.cmb;
  for (const id of ['coord', 'support', 'swap', 'forwardDeploy', 'pressure', 'intent']) assert.ok(c.rules.indexOf(id) >= 0, id);
  // Exploitation and the Probe are no base rules (the owner, 9 Dec 2026): a Terror 0 fight holds neither.
  for (const id of ['exploit', 'probe']) assert.ok(c.rules.indexOf(id) < 0, id);
  assert.equal(c.cap, 800);
  assert.ok(c.side.player.second > 0 && c.side.enemy.second > 0);
  assert.ok((c.side.player.movesPerTurn[2] || 0) > 0);
  // A second action is never counted on a side's turn with fewer than two baseline actions.
  for (const sd of ['player', 'enemy']) assert.ok(c.side[sd].second <= c.side[sd].turns);
  assert.ok(c.rounds === t.turns);
  assert.equal(t.illegal, 0);
});

test('the bot uses the Probe and the swap only where the rules give them', () => {
  // The choosers read the player's own view; under the classic rules neither action is open, so nothing is chosen.
  const Run = require('../js/run.js');
  const run = Run.newRun({ seed: 4, start: 'grandarmy', combat: {} });
  run.act = 1; run.newFloor = false;
  Run.setupFight(run, { id: run.map.rows[0][0].id, kind: 'fight' });
  Run.lockLineup(run);
  Run.beginFight(run);
  assert.equal(Players.combatCall(run.fight.game, {}), null);
});

test('compare.js plays both arms of a job from the same seed', () => {
  const j = { mode: 'fight', start: 'kennel', seed: 2, floor: 1, node: 'fight', stage: 'opening', bot: 'quick' };
  const a = playJob(Object.assign({ arm: 'classic' }, j)), b = playJob(Object.assign({ arm: 'combat' }, j));
  assert.equal(a.key, keyOf(Object.assign({ arm: 'classic' }, j)));
  assert.deepEqual(a.rec.cmb.rules, []);
  assert.ok(b.rec.cmb.rules.indexOf('coord') >= 0);
  // The same encounter and lineup on both arms.
  assert.equal(a.rec.name, b.rec.name);
  assert.deepEqual(a.rec.lineupTypes, b.rec.lineupTypes);
  assert.equal(a.rec.cmb.sanityBefore, b.rec.cmb.sanityBefore);
  // The report pairs them and writes its tables.
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cmp-'));
  const file = path.join(dir, 'f.jsonl'), json = path.join(dir, 'r.json'), md = path.join(dir, 't.md');
  fs.writeFileSync(file, JSON.stringify(a) + '\n' + JSON.stringify(b) + '\n');
  execFileSync(process.execPath, [path.join(__dirname, '../tools/playbot/compare-report.js'), '--fights', file, '--json', json, '--md', md]);
  const R = JSON.parse(fs.readFileSync(json, 'utf8'));
  assert.equal(R.fights.pairs, 1);
  assert.equal(R.fights.overall.rounds.n, 1);
  assert.equal(R.fights.overall.rounds.delta, b.rec.cmb.rounds - a.rec.cmb.rounds);
  assert.match(fs.readFileSync(md, 'utf8'), /Single fights \(1 matched pairs\)/);
});

test('batch.js --classic plays the classic rules; without it, the game\'s', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'batch-'));
  const run = (extra, out) => execFileSync(process.execPath, [path.join(__dirname, '../tools/playbot/batch.js'), '--mode', 'fight', '--kind', 'basic', '--runs', '1', '--threads', '1', '--floor', '1', ...extra, '--out', out], { stdio: 'pipe' });
  run(['--classic'], path.join(dir, 'a.json'));
  run([], path.join(dir, 'b.json'));
  const a = JSON.parse(fs.readFileSync(path.join(dir, 'a.json'), 'utf8'))[0], b = JSON.parse(fs.readFileSync(path.join(dir, 'b.json'), 'utf8'))[0];
  assert.deepEqual(a.cmb.rules, []);
  assert.ok(b.cmb.rules.indexOf('coord') >= 0);
});
