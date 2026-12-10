'use strict';
/* Masters that wake (docs/VARIETY.md item 2): the triggers, the bursts, the awake twists, the box's two lines and
 * its counter, the honesty of the pencil marks across a shuffle, the views and the bot's sampled worlds. */
const test = require('node:test');
const assert = require('node:assert');
const Engine = require('../js/engine.js');
const AI = require('../js/ai.js');
const C = require('../js/content.js');
const Run = require('../js/run.js');
const Deduce = require('../js/deduce.js');
const Players = require('../tools/playbot/players.js');
const Sim = require('../tools/playbot/sim.js');

/* A hand-set 8x8 board in battle: pieces as [type, r, c]. cfg: createGame extras (wake, twists, mods). */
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
const move = (s, id, r, c) => Engine.applyMove(s, { pieceId: id, r, c });
// The enemy's quiet shuffle back and forth along its back row, for turns where only the player matters.
function idle(s, id) {
  const p = Engine.byId(s, id), m = Engine.movesFor(s, p).find(x => !x.attack);
  return Engine.applyMove(s, { pieceId: id, r: m.r, c: m.c });
}
/* A fight played to the end by the horrors' AI on both sides, calling check(s, ev) after every move. */
function playOut(s, seed, check, cap) {
  const rng = Engine.makeRng(seed);
  let n = 0;
  while (s.phase === 'battle' && n++ < (cap || 400)) {
    const ev = Engine.applyMove(s, AI.chooseMove(Engine.viewFor(s, s.turn), { rng }));
    if (check) check(s, ev);
  }
}
/* A boss fight of a run, locked and begun, for master id at the given depth (combat: the rules it plays instead of the
 * game's, {} for the classic rules). */
function bossFight(id, depth, seed, combat) {
  const b = C.BOSSES[id];
  const run = Run.newRun(Object.assign({ seed: seed || 7, depth: depth || 0 }, combat ? { combat } : {}));
  run.act = b.act; run.newFloor = false; run.bosses[b.act] = id;
  for (const t of ['seer', 'runner', 'martyr', 'captain', 'sapper', 'assassin', 'runner'].slice(0, b.act + 1)) Run.addUnit(run, t);
  run.pos = run.map.rows[2][0].id;
  Run.enterNode(run, run.map.rows[3][0].id); Run.lockLineup(run);
  Run.beginFight(run);
  return run;
}

test('wake: every master but the Climber and the Moth-Mother has a wake the engine accepts', () => {
  for (const id of Object.keys(C.BOSSES)) {
    const b = C.BOSSES[id];
    if (id === 'climber' || id === 'mothmother') { assert.ok(!b.wake, id + ' should not wake yet'); continue; }
    assert.ok(b.wake, id + ' has no wake');
    assert.ok(Engine.WAKE_WHEN.includes(b.wake.when.kind), id);
    assert.ok(Engine.WAKE_BURSTS.includes(b.wake.burst), id);
    assert.ok(b.wake.twists.length >= 1, id + ' has no awake twist');
    assert.ok(!b.keeper, id + ': a master gets a wake or a keeper, never both');
  }
  assert.throws(() => Engine.createGame({ cols: 8, rows: 8, deployRows: 2, armies: { player: {}, enemy: {} }, wake: { when: { kind: 'never' }, burst: 'lamp' } }));
  assert.throws(() => Engine.createGame({ cols: 8, rows: 8, deployRows: 2, armies: { player: {}, enemy: {} }, wake: { when: { kind: 'turn', n: 2 }, burst: 'nothing' } }));
});

test('wake: a legacy turn trigger waits for army losses', () => {
  const s = hand([['runner', 7, 0], ['banner', 7, 7]], [['runner', 0, 0], ['banner', 0, 7]],
    { wake: { when: { kind: 'turn', n: 3 }, burst: 'lamp', twists: [{ kind: 'lamp', every: 2 }] } });
  for (let i = 0; i < 6; i++) {
    assert.ok(!move(s, 'p0', i % 2 ? 7 : 6, 0).woke);
    assert.ok(!idle(s, 'e0').woke);
  }
  assert.equal(Engine.wakeLeft(s), 1);
});

test('wake: falls trigger it at the right count, either side\'s move, and a mend does not take a fall back', () => {
  // Four movers of its own must fall; the player's 6 takes them one by one.
  const enemy = [['runner', 6, 1], ['runner', 6, 3], ['runner', 6, 5], ['seer', 5, 0], ['major', 0, 3], ['banner', 0, 7]];
  const s = hand([['captain', 7, 2], ['banner', 7, 7]], enemy,
    { wake: { when: { kind: 'moversLost', n: 3 }, burst: 'mend', twists: [{ kind: 'mend', every: 3 }] } });
  assert.equal(Engine.wakeLeft(s), 3);
  let woke = 0;
  const atk = (r, c) => { const ev = move(s, 'p0', r, c); if (ev.woke) woke++; return ev; };
  atk(6, 2); idle(s, 'e4');               // a step under the runners
  atk(6, 1); assert.equal(Engine.wakeLeft(s), 2); idle(s, 'e4');
  atk(6, 2); idle(s, 'e4');
  atk(6, 3); assert.equal(Engine.wakeLeft(s), 1); idle(s, 'e4');
  assert.equal(woke, 0);
  atk(6, 4); idle(s, 'e4');
  const ev = atk(6, 5);
  assert.equal(woke, 1, 'woke on the third fall');
  assert.ok(ev.woke && ev.woke.burst === 'mend' && ev.mended, 'the burst mended one');
  assert.ok(Engine.byId(s, ev.mended).alive);
  assert.equal(Engine.wakeLeft(s), 0);
  assert.equal(s.falls.enemy.runner, 3, 'the falls are kept although one stood up again');
  // The enemy side's own move can wake it too: a horror that attacks and falls.
  const t = hand([['captain', 5, 3], ['runner', 7, 0], ['banner', 7, 7]], [['runner', 4, 3], ['major', 0, 0], ['banner', 0, 7]],
    { wake: { when: { kind: 'fallen', type: 'runner', n: 1 }, burst: 'shuffle', twists: [{ kind: 'shuffle', every: 4 }] } });
  idle(t, 'p1');
  const e = move(t, 'e0', 5, 3);
  assert.equal(e.side, 'enemy');
  assert.ok(e.woke, 'its own fall woke it');
});

test('wake: the Mourner counts only horror losses, regardless of the printed rank', () => {
  const s = hand([['runner', 5, 0], ['captain', 6, 4], ['banner', 7, 7]],
    [['captain', 4, 0], ['runner', 5, 4], ['banner', 0, 7]], { wake: C.BOSSES.mourner.wake });
  assert.equal(Engine.wakeLeft(s), 1);
  assert.ok(!move(s, 'p0', 4, 0).woke);
  assert.equal(Engine.wakeLeft(s), 1);
  idle(s, 'e0');
  assert.ok(move(s, 'p1', 5, 4).woke);
});

test('wake: recurring twists count further losses and awake doctrine is added', () => {
  const s = hand([['warlord', 6, 0], ['runner', 7, 2], ['banner', 7, 7]],
    [['runner', 5, 0], ['runner', 4, 0], ['runner', 3, 0], ['runner', 0, 0], ['banner', 0, 7]],
    { wake: { when: { kind: 'armyHalf' }, burst: 'shuffle', twists: [{ kind: 'follow', every: 1 }], doctrine: { tiesWin: true } } });
  assert.ok(!move(s, 'p0', 5, 0).woke);
  idle(s, 'e3');
  const wake = move(s, 'p0', 4, 0);
  assert.ok(wake.woke && !wake.followed);
  assert.equal(s.mods.enemy.tiesWin, true);
  assert.ok(!idle(s, 'e3').followed);
  const next = move(s, 'p0', 3, 0);
  assert.ok(!next.woke);
  assert.equal(s.twistLoss.follow, 1);
});

test('wake: a mend burst never lands in a full zone', () => {
  // Its two rows full: nowhere to set a fallen horror back.
  const enemy = [];
  for (let r = 0; r < 2; r++) for (let c = 0; c < 8; c++) enemy.push([r === 0 && c === 7 ? 'banner' : 'mine', r, c]);
  enemy[8] = ['runner', 1, 0];
  const s = hand([['runner', 2, 0], ['runner', 7, 3], ['banner', 7, 7]], enemy,
    { wake: { when: { kind: 'turn', n: 1 }, burst: 'mend', twists: [{ kind: 'mend', every: 2 }] } });
  s.pieces.push({ id: 'e99', owner: 'enemy', type: 'runner', r: 4, c: 4, alive: false, revealed: true, seen: 'fight', quirks: [], kills: 0 });
  assert.equal(Engine.mendOne(s, 'enemy'), null, 'mendOne refuses a full zone');
  s.openingArmy.enemy = 30; // The surviving horrors fill every deployment square.
  const ev = move(s, 'p1', 6, 3);
  assert.ok(ev.woke, 'it still wakes');
  assert.ok(!ev.mended, 'but nothing is mended');
  assert.equal(Engine.byId(s, 'e99').alive, false);
});

test('wake: a shuffle burst clears the pencil marks, and the marks never lie across it', () => {
  const s = hand([['captain', 7, 2], ['runner', 7, 0], ['banner', 7, 7]], [['runner', 6, 2], ['seer', 0, 1], ['major', 0, 2], ['colonel', 0, 3], ['mine', 0, 5], ['banner', 0, 7]],
    { wake: { when: { kind: 'fallen', type: 'runner', n: 1 }, burst: 'shuffle', twists: [{ kind: 'shuffle', every: 4 }] } });
  // The player knows things of the hidden horrors before it wakes: a fact and a moved flag.
  Engine.learn(s, 'player', 'e1', ['mine', 'banner']);
  Engine.byId(s, 'e2').moved = true;
  s.zones.player.push({ ids: ['e3', 'e4'], type: 'mine', n: 1, why: 'test' });
  s.openingArmy.enemy = 9; // Four of the nine opening horrors are already gone.
  const ev = move(s, 'p0', 6, 2);
  assert.ok(ev.woke && ev.shuffled, 'it woke and shuffled');
  const v = Engine.viewFor(s, 'player');
  for (const p of v.pieces.filter(q => q.owner === 'enemy' && q.alive && !q.revealed)) {
    assert.ok(!v.facts[p.id], 'no fact left on ' + p.id);
    assert.equal(p.moved, false, p.id + ' reads as unmoved');
  }
  assert.equal(v.zones.length, 0, 'the zone over shuffled pieces is gone');
  // A whole fight against a shuffling master: every candidate list holds the true kind, after every move. The classic
  // rules (combat {}) and the combat rules (the game's), each over seeds from 1 to 8 and on until the check has covered a
  // waking and a shuffle while awake too (at most 40: the Grand Army's starting tactic, Close Order, moves the fights).
  for (const [label, combat, minSeeds, maxSeeds] of [['the classic rules', {}, 8, 40], ['the combat rules', null, 8, 40]]) {
    let shuffledAwake = 0, wokeAny = 0;
    for (let seed = 1; seed <= maxSeeds && (seed <= minSeeds || !(wokeAny >= 1 && shuffledAwake >= 1)); seed++) {
      const run = bossFight(['curator', 'lodger', 'unpicker', 'sleeper'][seed % 4], 0, seed, combat);
      const g = run.fight.game;
      assert.equal(!!g.mods.player.coord, !combat, label);
      let woke = false;
      playOut(g, seed, (st, e) => {
        if (e.woke) { woke = true; wokeAny++; }
        if (woke && e.shuffled) shuffledAwake++;
        const view = Engine.viewFor(st, 'player');
        const d = Deduce.deduce(view.pieces.filter(p => p.owner === 'enemy'), view.armies.enemy, view.facts, { zones: view.zones, farTypes: Engine.farTypes(view.mods.enemy) });
        for (const p of st.pieces) if (p.owner === 'enemy' && p.alive && !p.revealed && d.pieces[p.id]) {
          assert.ok(d.pieces[p.id].cands.includes(p.type), `${label}, seed ${seed}: the marks rule out the true ${p.type} of ${p.id}`);
        }
      }, combat ? 400 : 800);
      assert.equal(g.phase, 'over', label);
    }
    assert.ok(wokeAny >= 1 && shuffledAwake >= 1, `${label}: the check covered a waking (${wokeAny}) and a shuffle while awake (${shuffledAwake})`);
  }
});

test('wake: the box prints two lines and a counter, and they match the twists that run', () => {
  for (const id of Object.keys(C.BOSSES)) {
    const b = C.BOSSES[id];
    if (!b.wake) continue;
    for (const depth of [0, 3]) {
      const run = bossFight(id, depth, 3);
      const g = run.fight.game, w = C.wakeOf(g, b);
      const lines = C.twistRules(b, g.twists, g.maxTurns, g.mods.enemy, w);
      const asleep = lines.filter(l => /^Asleep:/.test(l)), awake = lines.filter(l => /^Awake/.test(l));
      assert.equal(asleep.length, 1, id); assert.equal(awake.length, 1, id);
      // Asleep: the twists the fight runs now, each in its own words.
      for (const t of g.twists) assert.ok(asleep[0].includes(C.twistSentence(t, g.maxTurns)), `${id} depth ${depth}: asleep line misses ${t.kind}`);
      // Awake: every twist it will run, at the depth's pace, and the burst.
      for (const t of g.wake.twists) assert.ok(awake[0].includes(`every ${t.every}`), `${id}: awake line misses every ${t.every}`);
      assert.ok(awake[0].includes(C.WAKE_BURST[g.wake.burst]), id + ': the burst');
      if (depth === 3) for (const t of g.wake.twists) assert.equal(t.every, b.wake.twists.find(x => x.kind === t.kind).every, id + ': Terror 3 seals the ordeal and does not bring the twists sooner');
      // The map's box says the same before the fight (without the live count).
      // A master with an ordeal (the ordeals pass, docs/ORDEALS.md 1.4) has nothing asleep but the ordeal: one line, "Wakes".
      const plan = Run.masterRules(run, b.act).filter(l => /^Asleep:|^Awake|^Wakes/.test(l));
      assert.equal(plan.length, Run.masterPlan(run, b.act).ordeals.length ? 1 : 2, id);
      // The counter.
      assert.match(C.wakeCounter(w), /to wake$|^Asleep$/, id);
      // Woken by hand: the box becomes one Awake line, naming the twists that now run, and the counter says so.
      Engine.withEvent(g, {}, ev => Engine.wakeUp(g, 'enemy', ev));
      const now = C.wakeOf(g, b), after = C.twistRules(b, g.twists, g.maxTurns, g.mods.enemy, now).filter(l => /^Asleep:|^Awake/.test(l));
      assert.equal(after.length, 1, id);
      for (const t of g.twists) assert.ok(after[0].includes(C.twistSentence(t, g.maxTurns)), id + ': awake line names ' + t.kind);
      assert.equal(C.wakeCounter(now), 'Awake');
      // The Rules in force card carries the same lines.
      const R = C.rulesInForce({ g, startId: run.startId, relics: [], boss: b, act: b.act });
      assert.ok(R.theirs.some(x => x.text === after[0]), id + ': rules in force');
    }
  }
});

test('wake: the counter is the same from either side\'s view, and the bot\'s worlds carry the wake', () => {
  const run = bossFight('follower', 0, 5);
  const g = run.fight.game;
  let checked = 0;
  playOut(g, 5, st => {
    const a = Engine.viewFor(st, 'player'), b = Engine.viewFor(st, 'enemy');
    assert.equal(Engine.wakeLeft(a), Engine.wakeLeft(st));
    assert.equal(Engine.wakeLeft(b), Engine.wakeLeft(st));
    assert.equal(a.awake, st.awake);
    if (st.phase === 'battle' && checked++ < 3) {
      const belief = Players.playerBelief(st);
      const w = Players.sampleWorld(st, belief, Engine.makeRng(checked));
      if (w) { assert.deepEqual(w.wake.when, st.wake.when); assert.equal(Engine.wakeLeft(w), Engine.wakeLeft(st)); }
    }
  }, 200);
  assert.ok(checked > 0);
});

test('wake: the firing has a report sentence, and the bot records waking', () => {
  const e = { rule: 'wake', side: 'enemy', ids: [], data: { kind: 'woke', burst: 'shuffle' }, seen: 'all' };
  const t = C.firedText(e, 'player');
  for (const b of Engine.WAKE_BURSTS) assert.ok(C.firedText(Object.assign({}, e, { data: { burst: b } }), 'player').length <= 100, b);
  assert.match(t, /wakes/);
  assert.ok(t.length <= 100, t);
  assert.equal(C.RULE_ICON.wake, 'i_wake');
  assert.ok(C.RULE_TIPS.wake);
  // Seeds are searched for a fight in which it wakes (the Volume library, docs/AI.md 3.5, lays fights out anew; the
  // check is that waking is recorded, not how often). The classic rules (combat {}) over seeds 1 to 12, as written; the
  // combat rules (the game's), whose fights are often decided before half an army falls, over seeds 1 to 40.
  for (const [label, combat, most] of [['the classic rules', {}, 12], ['the combat rules', null, 40]]) {
    let woke = 0, fights = 0;
    for (let seed = 1; seed <= most && !woke; seed++) {
      const f = Sim.playFloorFight(seed, 0, 'naive', Object.assign({ boss: 'follower' }, combat ? { combat } : {}), 'boss');
      fights++;
      assert.equal(f.hasWake, true);
      if (f.woke) { woke++; assert.ok(f.turnWoke >= 1 && f.turnWoke <= f.turns); assert.equal(f.twists.woke, 1); }
    }
    assert.ok(woke >= 1, `${label}: a master woke in one of ${fights} fights`);
  }
});

/* ---------- Review fixes ---------- */
test('wake: a game with no wake (a save from before masters woke) shows no wake, whatever its record says', () => {
  const run = bossFight('watchman', 0, 11);
  const g = run.fight.game, b = C.BOSSES.watchman;
  // As an older save resumes: the fight and its game carry no wake.
  delete run.fight.wake; delete g.wake; g.awake = false;
  const saved = JSON.parse(JSON.stringify(run));
  const back = Run.sanitize(saved) || saved;
  const g2 = back.fight.game;
  assert.equal(Engine.wakeLeft(g2), null, 'the engine runs no wake');
  assert.equal(C.wakeOf(g2, b), null, 'the box shows none');
  const lines = C.twistRules(b, g2.twists, g2.maxTurns, g2.mods.enemy, C.wakeOf(g2, b));
  assert.ok(!lines.some(l => /^Asleep:|^Awake/.test(l)), JSON.stringify(lines));
  for (const t of g2.twists) assert.ok(lines.includes(C.twistSentence(t, g2.maxTurns)), 'the twists it really runs');
  // The map, before the fight (no game), still reads the record.
  assert.ok(C.wakeOf(null, b));
});

test('wake: the box names the remaining army losses', () => {
  const w = { when: { kind: 'armyHalf' }, side: 'enemy', need: 2, burst: 'shuffle', twists: [] };
  assert.equal(C.wakeWhen(w, null), 'when half its starting horrors are gone');
  assert.equal(C.wakeWhen(w, 1), 'when one more of its horrors falls');
});

test('wake: the coach and How to play explain the common half-army threshold', () => {
  for (const b of Object.values(C.BOSSES).filter(b => b.wake)) assert.match(C.wakeHow(b.wake), /half its starting horrors/);
  assert.match(C.RULE_TIPS.wake, /half of its starting horrors/);
});
