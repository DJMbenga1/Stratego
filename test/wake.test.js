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
/* A boss fight of a run, locked and begun, for master id at the given depth. */
function bossFight(id, depth, seed) {
  const b = C.BOSSES[id];
  const run = Run.newRun({ seed: seed || 7, depth: depth || 0 });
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

test('wake: a turn trigger fires once, at the end of the player\'s move on that turn', () => {
  const s = hand([['runner', 7, 0], ['banner', 7, 7]], [['runner', 0, 0], ['banner', 0, 7]],
    { wake: { when: { kind: 'turn', n: 3 }, burst: 'lamp', twists: [{ kind: 'lamp', every: 2 }] } });
  const seen = [];
  const left = [];
  for (let i = 0; i < 12 && s.phase === 'battle'; i++) {
    left.push(Engine.wakeLeft(s));
    const ev = s.turn === 'player' ? move(s, 'p0', 7 - (i % 4 < 2 ? 1 : 0), 0) : idle(s, 'e0');
    if (ev.woke) seen.push({ turn: ev.woke.turn, side: ev.side, fired: ev.fired.filter(e => e.rule === 'wake').length });
  }
  assert.equal(seen.length, 1, 'woke exactly once');
  assert.deepEqual(seen[0], { turn: 3, side: 'player', fired: 1 });
  assert.equal(s.wokeTurn, 3);
  assert.deepEqual(left.slice(0, 5), [2, 2, 1, 1, 0], 'the counter runs down by turns');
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

test('wake: half its Drowned is counted as the fight begins; your falls can wake the Mourner', () => {
  const s = hand([['captain', 7, 2], ['banner', 7, 7]], [['martyr', 0, 0], ['martyr', 0, 1], ['martyr', 0, 2], ['major', 0, 4], ['banner', 0, 7]],
    { wake: { when: { kind: 'fallen', type: 'martyr', half: true }, burst: 'call2', twists: [{ kind: 'vigil', every: 3 }] } });
  assert.equal(s.wake.need, 2, 'half of three, rounded up');
  assert.equal(Engine.wakeLeft(s), 2);
  const m = hand([['runner', 5, 0], ['runner', 5, 4], ['runner', 7, 0], ['banner', 7, 7]], [['captain', 4, 0], ['captain', 4, 4], ['major', 0, 3], ['banner', 0, 7]],
    { wake: { when: { kind: 'moversLost', n: 2, side: 'player' }, burst: 'call', twists: [{ kind: 'vigil', every: 4 }] } });
  assert.equal(Engine.wakeLeft(m), 2);
  move(m, 'p0', 4, 0);   // the runner attacks a 6 and falls
  assert.equal(Engine.wakeLeft(m), 1);
  idle(m, 'e2');
  const ev = move(m, 'p1', 4, 4);
  assert.ok(ev.woke, 'your second fall woke her');
  assert.ok(ev.called, 'and she knows one of your pieces');
  assert.equal(Engine.byId(m, ev.called).owner, 'player');
});

test('wake: awake twists count from the turn it woke, and a doctrine it gains is added', () => {
  const s = hand([['runner', 7, 0], ['runner', 7, 2], ['banner', 7, 7]], [['runner', 0, 0], ['seer', 0, 2], ['banner', 0, 7]],
    { twists: [{ kind: 'vigil', every: 100 }], wake: { when: { kind: 'turn', n: 2 }, burst: 'shuffle', twists: [{ kind: 'follow', every: 2 }], doctrine: { tiesWin: true } } });
  const log = [];
  for (let i = 0; i < 10 && s.phase === 'battle'; i++) {
    const ev = s.turn === 'player' ? move(s, 'p0', i % 4 < 2 ? 6 : 7, 0) : idle(s, 'e0');
    log.push({ side: ev.side, turn: ev.turnCount, woke: !!ev.woke, followed: !!ev.followed });
  }
  assert.ok(s.awake);
  assert.deepEqual(s.twists, [{ kind: 'follow', every: 2 }], 'the awake twists replace the asleep ones');
  assert.equal(s.mods.enemy.tiesWin, true);
  const w = log.findIndex(x => x.woke);
  assert.equal(log[w].turn, 2);
  assert.ok(!log.slice(w, w + 3).some(x => x.followed), 'no twist on the turn it woke');
  const firstFollow = log.findIndex(x => x.followed);
  assert.equal(log[firstFollow].side, 'enemy');
  assert.equal(log[firstFollow].turn, 3, 'two of its turns after it woke (its turns 2 and 3)');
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
  const ev = move(s, 'p0', 6, 2);   // the 6 takes the runner: the first of its runners falls
  assert.ok(ev.woke && ev.shuffled, 'it woke and shuffled');
  const v = Engine.viewFor(s, 'player');
  for (const p of v.pieces.filter(q => q.owner === 'enemy' && q.alive && !q.revealed)) {
    assert.ok(!v.facts[p.id], 'no fact left on ' + p.id);
    assert.equal(p.moved, false, p.id + ' reads as unmoved');
  }
  assert.equal(v.zones.length, 0, 'the zone over shuffled pieces is gone');
  // A whole fight against a shuffling master: every candidate list holds the true kind, after every move.
  let shuffledAwake = 0, wokeAny = 0;
  for (let seed = 1; seed <= 8; seed++) {
    const run = bossFight(['curator', 'lodger', 'unpicker', 'sleeper'][seed % 4], 0, seed);
    const g = run.fight.game;
    let woke = false;
    playOut(g, seed, (st, e) => {
      if (e.woke) { woke = true; wokeAny++; }
      if (woke && e.shuffled) shuffledAwake++;
      const view = Engine.viewFor(st, 'player');
      const d = Deduce.deduce(view.pieces.filter(p => p.owner === 'enemy'), view.armies.enemy, view.facts, { zones: view.zones, farTypes: Engine.farTypes(view.mods.enemy) });
      for (const p of st.pieces) if (p.owner === 'enemy' && p.alive && !p.revealed && d.pieces[p.id]) {
        assert.ok(d.pieces[p.id].cands.includes(p.type), `seed ${seed}: the marks rule out the true ${p.type} of ${p.id}`);
      }
    });
    assert.equal(g.phase, 'over');
  }
  assert.ok(wokeAny >= 1 && shuffledAwake >= 1, `the check covered a waking (${wokeAny}) and a shuffle while awake (${shuffledAwake})`);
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
      for (const t of g.wake.twists) assert.ok(awake[0].includes(`every ${t.every}`.replace(/(\d+)$/, n => n + (n === '2' ? 'nd' : n === '3' ? 'rd' : 'th'))), `${id}: awake line misses every ${t.every}`);
      assert.ok(awake[0].includes(C.WAKE_BURST[g.wake.burst]), id + ': the burst');
      if (depth === 3) for (const t of g.wake.twists) assert.ok(t.every === Math.max(2, b.wake.twists.find(x => x.kind === t.kind).every - 1), id + ': depth 3 brings the awake twists a turn sooner');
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
  // check is that waking is recorded, not how often).
  let woke = 0, fights = 0;
  for (let seed = 1; seed <= 12 && !woke; seed++) {
    const f = Sim.playFloorFight(seed, 0, 'naive', { boss: 'follower' }, 'boss');
    fights++;
    assert.equal(f.hasWake, true);
    if (f.woke) { woke++; assert.ok(f.turnWoke >= 1); assert.equal(f.twists.woke, 1); }
  }
  assert.ok(woke >= 1, `a master woke in one of ${fights} fights`);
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

test('wake: a movers trigger is worded as falls, which is how it counts (a mended piece that falls again counts again)', () => {
  const w = { when: { kind: 'moversLost', n: 3 }, side: 'enemy', burst: 'shuffle', twists: [] };
  assert.equal(C.wakeWhen(w, null), 'after three falls of its movers');
  assert.equal(C.wakeWhen(Object.assign({}, w, { when: { kind: 'moversLost', n: 3, side: 'player' } }), null), 'after three falls of your movers');
  assert.equal(C.wakeWhen(w, 1), 'when one more of its movers falls');
  // The engine: one mover falls, is mended, and falls again: two falls.
  const s = hand([['captain', 4, 3], ['banner', 7, 0], ['major', 7, 7]], [['runner', 3, 3], ['runner', 0, 5], ['banner', 0, 0], ['major', 0, 7]],
    { wake: { when: { kind: 'moversLost', n: 3 }, burst: 'shuffle', twists: [] } });
  const need = Engine.wakeLeft(s);
  move(s, 'p0', 3, 3);
  assert.equal(Engine.wakeLeft(s), need - 1);
  assert.equal(Engine.mendOne(s, 'enemy'), 'e0');
  // Set the mended runner beside the 6 and take it again.
  const e0 = Engine.byId(s, 'e0');
  e0.r = 3; e0.c = 4;
  idle(s, 'e3');
  const ev = move(s, 'p0', 3, 4);
  assert.equal(ev.attack.result, 'attacker');
  assert.equal(Engine.wakeLeft(s), need - 2, 'a second fall of the same piece counts, as the words say');
  // Every master's printed movers trigger reads as falls.
  for (const id of Object.keys(C.BOSSES)) {
    const b = C.BOSSES[id];
    if (b.wake && b.wake.when.kind === 'moversLost') assert.match(C.wakeLines(C.wakeOf(null, b), 60)[1], /^Awake, after \w+ falls of (its|your) movers:/, id);
  }
});

test('wake: the coach and How to play say who sets each master off', () => {
  assert.match(C.wakeHow(C.BOSSES.watchman.wake), /turn 20 whatever you do/);
  assert.match(C.wakeHow(C.BOSSES.sleeper.wake), /turn 15 whatever you do/);
  assert.match(C.wakeHow(C.BOSSES.mourner.wake), /your losses/);
  assert.match(C.wakeHow(C.BOSSES.lodger.wake), /you choose when/);
  assert.match(C.wakeHow(C.BOSSES.curator.wake), /you choose when/);
  assert.match(C.RULE_TIPS.wake, /A turn wakes it whatever you do; falls of its own pieces, when you choose/);
  assert.ok(!/^.*You choose when to set it off/.test(C.RULE_TIPS.wake));
});
