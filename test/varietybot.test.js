'use strict';
/* The variety pass's bot stage (docs/VARIETY.md items 2 and 3): the smart bot steels only an attack its notes give
 * under half to win, a look-ahead world that wakes the master can be charged for the awake twists it cannot see, and
 * the fight records say how a waking fight went (the lead at waking, lead changes after it, Steels that saved). */
const test = require('node:test');
const assert = require('node:assert');
const Engine = require('../js/engine.js');
const Players = require('../tools/playbot/players.js');
const Sim = require('../tools/playbot/sim.js');

function hand(player, enemy, cfg) {
  const army = list => list.reduce((a, [t]) => { a[t] = (a[t] || 0) + 1; return a; }, {});
  const s = Engine.createGame(Object.assign({ cols: 8, rows: 8, deployRows: 2, maxTurns: 60, armies: { player: army(player), enemy: army(enemy) } }, cfg || {}));
  const mk = (id, owner, [type, r, c]) => ({ id, owner, type, r, c, alive: true, revealed: false, seen: null, mask: null, moved: false, movedFar: false,
    far: 0, steps: 0, lastFrom: null, quirks: [], moveOnce: 0, kills: 0, unit: null });
  player.forEach((x, i) => s.pieces.push(mk('p' + i, 'player', x)));
  enemy.forEach((x, i) => s.pieces.push(mk('e' + i, 'enemy', x)));
  Engine.startBattle(s, {});
  return s;
}

test('the bot steels only an attack its notes give under steelMaxWin (0.5) to win', () => {
  // A runner of yours in line with a hidden horror that may be their 6, their book or their runner.
  const mk = () => hand([['runner', 6, 3], ['banner', 7, 3], ['major', 7, 6]], [['captain', 3, 3], ['banner', 0, 0], ['runner', 0, 7]], { mods: { player: { steel: 1 } } });
  const s = mk();
  const run = { mode: 'run', act: 1, sanity: 40, maxSanity: 40, fight: { game: s } };
  const cfg = { samples: 8, depth: 1, width: 4, steelPrice: 0 };
  const core = Players.searchCore(s, Object.assign({}, cfg, { always: true }), Engine.makeRng(3), []);
  const view = Engine.viewFor(s, 'player');
  const m = { pieceId: 'p0', r: 3, c: 3, attack: 'e0' };
  const est = Players.steelEstimate(s, view, core.belief, m);
  assert.ok(est > 0 && est < 0.5, 'the estimate the fight screen shows: ' + est);
  assert.equal(Players.steelEstimate(s, view, core.belief, { pieceId: 'p0', r: 5, c: 3 }), 1, 'a move that is not an attack');
  const a = Players.steelCall(run, s, cfg, core);
  assert.ok(a && a.then.attack === 'e0', 'steeled under the default');
  assert.equal(Players.steelCall(run, s, Object.assign({}, cfg, { steelMaxWin: est - 0.01 }), core), null, 'an attack likelier than the bar to win is not steeled');
  assert.ok(Players.steelCall(run, s, Object.assign({}, cfg, { steelMaxWin: est + 0.01 }), core), 'just under the bar it is');
  // A 4 against a horror that can only be their runner or their book: nothing to save, never steeled.
  const t = hand([['major', 6, 3], ['banner', 7, 3]], [['runner', 3, 3], ['banner', 0, 0]], { mods: { player: { steel: 1 } } });
  const runT = { mode: 'run', act: 1, sanity: 40, maxSanity: 40, fight: { game: t } };
  const coreT = Players.searchCore(t, Object.assign({}, cfg, { always: true }), Engine.makeRng(3), []);
  assert.equal(Players.steelEstimate(t, Engine.viewFor(t, 'player'), coreT.belief, { pieceId: 'p0', r: 3, c: 3, attack: 'e0' }), 1);
  assert.equal(Players.steelCall(runT, t, cfg, coreT), null);
});

test('a look-ahead world that wakes the master is charged cfg.wakePrice for its wake burst; one awake at the root is not', () => {
  const wake = { when: { kind: 'armyHalf' }, burst: 'shuffle', twists: [{ kind: 'shuffle', every: 4 }] };
  const s = hand([['captain', 6, 3], ['banner', 7, 0], ['major', 7, 6], ['colonel', 7, 7]], [['mine', 0, 3], ['banner', 0, 0], ['major', 0, 5], ['mine', 0, 7]], { wake });
  const w = Players.sampleWorld(s, Players.playerBelief(s), Engine.makeRng(2));
  assert.equal(w.awakeAtRoot, false, 'the root was asleep');
  const base = Players.evaluate(w, {});
  const woke = JSON.parse(JSON.stringify(w)); woke.awake = true; woke.turnCount = 15;
  assert.equal(Players.evaluate(woke, {}), base, 'no price by default');
  const charged = base - Players.evaluate(woke, { wakePrice: 4 });
  assert.ok(Math.abs(charged - 4) < 1e-9, 'the wake price: ' + charged);
  woke.awakeAtRoot = true;
  assert.equal(Players.evaluate(woke, { wakePrice: 4 }), base, 'already awake at the root: nothing more');
  // A world already at the attrition threshold wakes on the next move.
  w.openingArmy.enemy = 6;
  const moveOn = { pieceId: 'p0', r: 5, c: 3 };
  const worlds = [{ w, seed: 1 }, { w, seed: 2 }];
  const plain = Players.playOut(worlds, moveOn, {}, 3), priced = Players.playOut(worlds, moveOn, { wakePrice: 4 }, 3);
  assert.ok(priced < plain, `priced ${priced} under ${plain}`);
});

test('the fight record says the lead at waking, the lead changes after it, and the Steels that saved a losing attack', () => {
  // The classic rules (combat {}): the Watchman wakes (half its army lost) on turn 20 or later. The combat rules (the
  // game's): two actions a turn, and the horrors' pursuit, bring those losses sooner, so no pace is held there: the
  // waking turn is one the fight reached. The horrors keep their army whole more often there (a fight they win ends
  // before half is lost), so the fights go on past the third seed until one wakes, to the twenty-fourth (since the
  // horrors' look-ahead from skill 1, 9 Dec 2026, the first waking fight is the thirteenth).
  for (const [label, combat, pace] of [['the classic rules', {}, 20], ['the combat rules', null, 1]]) {
    let woke = 0;
    for (let seed = 1; seed <= 24 && (seed <= 3 || !woke); seed++) {
      const f = Sim.playFloorFight(seed, 0, 'smart', Object.assign({ boss: 'watchman', samples: 1, depth: 1, width: 2 }, combat ? { combat } : {}), 'boss');
      assert.equal(f.hasWake, true);
      assert.ok(f.leadChangesAwake >= 0 && f.leadChangesAwake <= f.leadChanges);
      assert.ok((f.steelSaved || 0) <= f.steels);
      assert.ok(!('wakeIdx' in f));
      if (f.woke) { woke++; assert.equal(typeof f.leadAtWake, 'number'); assert.ok(f.turnWoke >= pace && f.turnWoke <= f.turns, `${label}: woke on turn ${f.turnWoke} of ${f.turns}`); }
      else assert.equal(f.leadChangesAwake, 0);
    }
    assert.ok(woke >= 1, label + ': the Watchman woke in at least one fight');
  }
});

test('a fallen master gives back C.SANITY.bossWin (5 since the bot stage), never past the limit', () => {
  const C = require('../js/content.js'), Run = require('../js/run.js');
  assert.equal(C.SANITY.bossWin, 5);
  const b = C.BOSSES.curator;
  const run = Run.newRun({ seed: 7, start: 'grandarmy' });
  run.act = b.act; run.newFloor = false; run.bosses[b.act] = 'curator';
  run.pos = run.map.rows[2][0].id; Run.enterNode(run, run.map.rows[3][0].id); Run.lockLineup(run); Run.beginFight(run);
  run.sanity = 20;
  // Destroyed awake (the sanity pass: asleep it gives C.SANITY.bossSleep), with none of yours fallen: the roll call too.
  const g = run.fight.game; g.phase = 'over'; g.winner = 'player'; g.reason = 'banner'; g.awake = true;
  const sum = Run.endFight(run);
  assert.ok(sum.won);
  assert.equal(sum.master, 5);
  // Every won fight but the last master's also returns C.SANITY.victory (docs/SANITY.md 23).
  assert.equal(sum.sanity, 5 + C.SANITY.rollCall.clean + C.SANITY.victory); assert.equal(run.sanity, 20 + 5 + C.SANITY.rollCall.clean + C.SANITY.victory);
});
