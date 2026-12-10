'use strict';
/* The set-out choice (the owner, 9 Dec 2026; docs/ENGINE_REWORK.md 7.1): as a descent begins, before Floor I's first
 * room, one of a rare piece, a rare tactic and a rare relic, never a legendary, on dice of its own. */
const test = require('node:test');
const assert = require('node:assert/strict');
const Engine = require('../js/engine.js');
const C = require('../js/content.js');
const Run = require('../js/run.js');

const PARTIES = Object.keys(C.STARTS).filter(id => id !== 'library');
const tier = q => (C.QUIRKS[q] && C.QUIRKS[q].tier) || 1;

test('a descent sets out with a choice of a rare piece, a rare tactic and a rare relic, never a legendary', () => {
  for (const start of PARTIES) for (let seed = 1; seed <= 12; seed++) {
    const run = Run.newRun({ seed, start, unlocks: seed % 2 ? 'all' : undefined });
    assert.ok(Run.setOut(run), `${start} ${seed}`);
    assert.equal(run.screen, 'reward');
    const p = run.pending;
    assert.ok(p.setOut && p.passOnly);
    assert.deepEqual(p.options.map(o => o.kind), ['unit', 'tactic', 'relic'], `${start} ${seed}`);
    const [piece, tactic, relic] = p.options;
    assert.ok(Engine.INFO[piece.type].mover, 'a piece that moves');
    assert.equal(piece.rarity, 'rare');
    assert.ok(piece.quirks.some(q => tier(q) === 3), 'carrying a rare ability');
    assert.ok(!piece.specialist, 'never a named specialist');
    assert.notEqual(C.TACTICS[tactic.id].rarity, 'legendary');
    assert.ok(Run.tacticOpen(run, C.TACTICS[tactic.id]));
    assert.notEqual(C.RELICS[relic.id].rarity, 'legendary');
    assert.equal(Run.takeSilver(run), 0, 'passing pays nothing');
    // Once a descent: dealt again, it deals nothing.
    assert.equal(Run.setOut(run), false);
  }
  // Rare wherever a rare is open: over many descents the tactic and the relic are rare.
  let rareT = 0, rareR = 0, n = 0;
  for (let seed = 1; seed <= 40; seed++) {
    const run = Run.newRun({ seed, start: PARTIES[seed % PARTIES.length] });
    Run.setOut(run);
    const [, t, r] = run.pending.options;
    n++; if (C.TACTICS[t.id].rarity === 'rare') rareT++; if (C.RELICS[r.id].rarity === 'rare') rareR++;
  }
  assert.equal(rareT, n, 'a rare tactic');
  assert.equal(rareR, n, 'a rare relic');
});

test('the set-out dice are its own: the map, the masters and the fights\' dice are the same whichever card is taken', () => {
  for (const start of PARTIES) {
    const plain = Run.newRun({ seed: 31, start });
    const states = [0, 1, 2, null].map(i => {
      const run = Run.newRun({ seed: 31, start });
      Run.setOut(run);
      const text = Run.chooseReward(run, i);
      assert.ok(text, `${start} card ${i}`);
      assert.equal(run.screen, 'map');
      assert.equal(run.pending, null);
      return run;
    });
    for (const run of states) {
      assert.equal(run.rngState, plain.rngState, start);
      assert.deepEqual(run.map, plain.map);
      assert.deepEqual(run.bosses, plain.bosses);
    }
    const [a, b, c, d] = states;
    assert.equal(a.army.length, plain.army.length + 1, 'the piece joins');
    assert.equal(b.tactics.length, plain.tactics.length + 1, 'the tactic is held');
    assert.equal(c.relics.length, plain.relics.length + 1, 'the relic is held');
    assert.deepEqual([d.army.length, d.tactics.length, d.relics.length, d.silver], [plain.army.length, plain.tactics.length, plain.relics.length, plain.silver], 'passed: nothing');
  }
});

test('no set-out choice for a single fight, the classic rules, or a descent already under way; a save keeps it', () => {
  assert.equal(Run.setOut(Run.quickFight('skirmish', 12345)), false);
  const classic = Run.newRun({ seed: 3, start: 'grandarmy', flags: ['classic'] });
  assert.equal(Run.setOut(classic), false);
  assert.equal(classic.screen, 'map');
  const off = Run.newRun({ seed: 3, start: 'grandarmy', flags: ['-rewardEconomy'] });
  assert.equal(Run.setOut(off), false);
  const going = Run.newRun({ seed: 3, start: 'grandarmy' });
  going.stats.fights = 1;
  assert.equal(Run.setOut(going), false);
  const run = Run.newRun({ seed: 3, start: 'grandarmy' });
  Run.setOut(run);
  const back = Run.sanitize(JSON.parse(JSON.stringify(run)));
  assert.equal(back.screen, 'reward');
  assert.ok(back.pending.setOut);
  assert.deepEqual(back.pending.options, run.pending.options);
  assert.equal(Run.setOut(back), false, 'never dealt twice');
});

test('the pace tool reads the playbot’s descents: each floor’s holdings, the ordinary screens and the set-out card', () => {
  const fs = require('fs'), os = require('os'), path = require('path'), { execFileSync } = require('child_process');
  const Sim = require('../tools/playbot/sim.js');
  const recs = [2, 3, 4].map(seed => Sim.playDescent(seed, 'naive', { start: 'asylum' }));
  for (const r of recs) {
    assert.ok(r.floorStarts.length && r.floorStarts.every(s => Array.isArray(s.tactics)), 'each floor records its tactics');
    assert.equal(r.offers[0].screen, 'set-out');
  }
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pace-')), file = path.join(dir, 'd.json');
  fs.writeFileSync(file, JSON.stringify(recs));
  const out = execFileSync(process.execPath, [path.join(__dirname, '..', 'tools', 'playbot', 'pace.js'), file], { encoding: 'utf8' });
  fs.rmSync(dir, { recursive: true, force: true });
  assert.match(out, /^3 descents/);
  assert.match(out, /\| Floor I \| 3 \|/);
  assert.match(out, /Set-out choices \(3\)/);
  assert.match(out, /\| asylum \| 3 \|/);
  assert.match(out, /Floor I cleared, by the set-out card: /);
});
