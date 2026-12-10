'use strict';
/* Nerve (docs/VARIETY.md item 3): Steel (the steel rule and action), no free refill on a new floor, Shaken under a
 * quarter of the limit, zero sanity taking Steel away, the Lantern beside Steel, the texts and the bot. */
const test = require('node:test');
const assert = require('node:assert');
const Engine = require('../js/engine.js');
const C = require('../js/content.js');
const Run = require('../js/run.js');
const Deduce = require('../js/deduce.js');
const Players = require('../tools/playbot/players.js');

/* A hand-set 8x8 board in battle: pieces as [type, r, c]. mods: { player, enemy }. */
function hand(player, enemy, mods) {
  const army = list => list.reduce((a, [t]) => { a[t] = (a[t] || 0) + 1; return a; }, {});
  const s = Engine.createGame({ cols: 8, rows: 8, deployRows: 2, maxTurns: 60, armies: { player: army(player), enemy: army(enemy) }, mods: mods || {} });
  const mk = (id, owner, [type, r, c]) => ({ id, owner, type, r, c, alive: true, revealed: false, seen: null, mask: null, moved: false, movedFar: false,
    far: 0, steps: 0, lastFrom: null, quirks: [], moveOnce: 0, kills: 0, unit: null });
  player.forEach((x, i) => s.pieces.push(mk('p' + i, 'player', x)));
  enemy.forEach((x, i) => s.pieces.push(mk('e' + i, 'enemy', x)));
  Engine.startBattle(s, {});
  return s;
}
const move = (s, id, r, c) => Engine.applyMove(s, { pieceId: id, r, c });
const steel = s => Engine.useAction(s, 'player', 'steel', null);
// A runner of yours below a hidden 6 and a hidden 1; the horrors' book and a spare piece far off.
const board = (mods, extra) => hand([['runner', 4, 3], ['runner', 4, 5], ['banner', 7, 0]].concat(extra || []),
  [['captain', 3, 3], ['assassin', 3, 5], ['banner', 0, 0], ['major', 0, 7]], { player: Object.assign({ steel: 1 }, mods) });

/* ---------- The engine: the steel rule and action ---------- */
test('Steel turns a losing attack into a draw-back, both revealed, and is spent', () => {
  const s = board();
  assert.equal(Engine.usesLeft(s, 'player', 'steel'), 1);
  assert.ok(Engine.canAction(s, 'player', 'steel'));
  const ev0 = steel(s);
  assert.ok(ev0, 'steeled');
  assert.equal(ev0.fired[0].rule, 'steel'); assert.equal(ev0.fired[0].data.kind, 'steel');
  assert.ok(Engine.steeled(s, 'player'));
  assert.equal(s.turn, 'player', 'Steel is free of the turn');
  // The odds on screen and the AI read it from the view: an armed side's mover draws back from a loss, not a trade.
  const v = Engine.viewFor(s, 'player');
  assert.ok(Engine.drawsBack(v, Engine.byId(v, 'p0')));
  assert.ok(!Engine.drawsBack(v, Engine.byId(v, 'p0'), 'both'));
  assert.ok(Engine.steeled(Engine.viewFor(s, 'enemy'), 'player'), 'the press is public');
  const ev = move(s, 'p0', 3, 3);
  assert.equal(ev.attack.result, 'withdrew'); assert.equal(ev.attack.would, 'defender'); assert.ok(ev.attack.bySteel);
  assert.ok(Engine.byId(s, 'p0').alive && Engine.byId(s, 'p0').revealed && Engine.byId(s, 'e0').revealed);
  assert.deepEqual([Engine.byId(s, 'p0').r, Engine.byId(s, 'p0').c], [4, 3], 'both stay where they stood');
  const f = ev.fired.find(e => e.rule === 'steel');
  assert.ok(f && f.data.steel, 'fired under Steel');
  assert.ok(!Engine.steeled(s, 'player'));
  assert.equal(Engine.usesLeft(s, 'player', 'steel'), 0);
  assert.equal(s.turn, 'enemy', 'the attack used the turn');
});

test('Steel leaves a winning attack alone and is spent on it; a trade still trades; it lapses with the turn', () => {
  // A win: the runner against the hidden 1.
  let s = board();
  steel(s);
  let ev = move(s, 'p1', 3, 5);
  assert.equal(ev.attack.result, 'attacker'); assert.ok(!ev.attack.bySteel);
  assert.ok(!ev.fired.some(e => e.rule === 'steel'));
  assert.ok(!Engine.steeled(s, 'player'), 'spent whatever the attack gave');
  // A trade: a runner into a runner.
  s = hand([['runner', 4, 3], ['banner', 7, 0], ['major', 7, 7]], [['runner', 3, 3], ['banner', 0, 0], ['major', 0, 7]], { player: { steel: 1 } });
  steel(s);
  ev = move(s, 'p0', 3, 3);
  assert.equal(ev.attack.result, 'both', 'a trade still trades');
  assert.ok(!Engine.steeled(s, 'player'));
  // No attack this turn: it lapses at the turn's end, and is gone for the fight.
  s = board();
  steel(s);
  move(s, 'p0', 5, 3);
  assert.ok(!Engine.steeled(s, 'player'));
  move(s, 'e3', 1, 7);
  assert.equal(Engine.usesLeft(s, 'player', 'steel'), 0);
  assert.ok(!Engine.canAction(s, 'player', 'steel'));
  ev = move(s, 'p0', 4, 3);
  assert.ok(!ev.fired.some(e => e.rule === 'steel'));
});

test('Steel is refused without the mod, off your turn, twice, or outside battle; both sides go through one path', () => {
  const none = board({ steel: 0 });
  assert.ok(!Engine.actionHeld(none, 'player', 'steel'));
  assert.equal(steel(none), null);
  const s = board();
  assert.ok(steel(s));
  assert.equal(steel(s), null, 'once a fight');
  const t = board();
  move(t, 'p0', 5, 3);
  assert.equal(t.turn, 'enemy');
  assert.equal(steel(t), null, 'not on the horrors’ turn');
  // The horrors may hold it too (no master does today): the same action and rule.
  const e = hand([['captain', 4, 3], ['banner', 7, 0], ['major', 7, 7]], [['runner', 3, 3], ['banner', 0, 0], ['major', 0, 7]], { enemy: { steel: 1 } });
  move(e, 'p2', 6, 7);
  assert.ok(Engine.useAction(e, 'enemy', 'steel', null));
  const ev = move(e, 'e0', 4, 3);
  assert.equal(ev.attack.result, 'withdrew');
  assert.ok(ev.fired.some(x => x.rule === 'steel' && x.side === 'enemy'));
});

test('Steel keeps a seer’s own draw-back, saves a Forward!’s second move, and comes before the Lantern', () => {
  // A seer's own counted draw-back is not spent where Steel saves it.
  let s = hand([['seer', 4, 3], ['banner', 7, 0], ['major', 7, 7]], [['captain', 3, 3], ['banner', 0, 0], ['major', 0, 7]], { player: { steel: 1 } });
  steel(s);
  let ev = move(s, 'p0', 3, 3);
  assert.equal(ev.attack.result, 'withdrew');
  assert.ok(ev.fired.some(e => e.rule === 'steel'));
  assert.equal(Engine.byId(s, 'p0').withdraws, 1, 'the seer keeps her own');
  // Forward!: a step, then the attack, in one turn: Steel holds until the turn's first attack.
  s = board({ forward: 1 });
  assert.ok(Engine.useAction(s, 'player', 'forward', null));
  steel(s);
  move(s, 'p1', 5, 5);
  assert.ok(Engine.steeled(s, 'player'), 'a step is not the attack');
  ev = move(s, 'p0', 3, 3);
  assert.equal(ev.attack.result, 'withdrew'); assert.ok(ev.attack.bySteel);
  // With the Lantern (a run never gives both; a hand-set fight can): Steel saves first, the Lantern is not used.
  s = board({ lanternBack: true });
  steel(s);
  ev = move(s, 'p0', 3, 3);
  assert.ok(ev.attack.bySteel && !ev.fired.some(e => e.rule === 'lanternBack'));
  assert.ok(!(s.memo.player.lanternBack && s.memo.player.lanternBack.used));
});

test('the pencil marks and the odds stay honest with Steel armed', () => {
  const s = board();
  steel(s);
  const v = Engine.viewFor(s, 'player');
  const b = Players.playerBelief(s);
  const p = Engine.byId(v, 'p0'), q = Engine.byId(v, 'e0');
  const o = Deduce.attackOdds(p.type, Deduce.distOf(b, q), Engine.fightOpts(v, p.id, q.id));
  // Nothing in the view names the hidden pieces; the marks still allow the true kind.
  assert.ok(b.pieces.e0.cands.indexOf('captain') >= 0);
  assert.ok(o.win + o.lose + o.tie + (o.withdraw || 0) > 0.99);
});

/* ---------- The run ---------- */
function bossWon(seed, act) {
  const run = Run.newRun({ seed: seed || 5 });
  run.act = act || 1;
  run.pending = { boss: true };
  return run;
}
test('a new floor raises the limit and restores nothing', () => {
  const run = bossWon(5, 1);
  run.sanity = 20; const max = run.maxSanity, routed = run.floorRouted;
  // afterReward is reached through chooseReward with nothing taken (silver).
  run.screen = 'reward'; run.pending.options = [];
  Run.chooseReward(run, null);
  assert.equal(run.act, 2);
  // The sanity pass (docs/SANITY.md 5.2): the steady ceiling rises more after a floor with no rout.
  assert.equal(run.maxSanity, max + (routed ? C.SANITY.maxPerFloor : C.SANITY.maxSteady));
  assert.equal(run.sanity, 20, 'no refill');
  // The dead fields are gone.
  for (const k of ['max', 'loss', 'eliteLoss']) assert.ok(!(k in C.SANITY), k);
  assert.deepEqual(C.SANITY.steel, [3, 3, 4, 4, 5, 5]);
});

function fightRun(seed, opts) {
  const run = Run.newRun({ seed: seed || 11 });
  run.newFloor = false;
  Object.assign(run, opts || {});
  const node = Run.availableNodes(run).map(id => Run.nodeById(run, id)).find(n => n.kind === 'fight') || Run.nodeById(run, Run.availableNodes(run)[0]);
  run.map.rows.forEach(r => r.forEach(n => { if (n.id === node.id) n.kind = 'fight'; }));
  Run.enterNode(run, node.id);
  Run.lockLineup(run);
  return run;
}
test('Steel in a descent: its price by floor, paid once, refused at or under its cost; none with the Lantern', () => {
  assert.deepEqual([1, 2, 3, 4, 5, 6].map(a => C.steelCost(a)), [3, 3, 4, 4, 5, 5]);
  const run = fightRun(11);
  const g = run.fight.game;
  assert.equal(g.mods.player.steel, 1);
  assert.match(Run.steelWhy(run), /No Steel/, 'not before the fight starts');
  assert.ok(!Engine.canAction(g, 'player', 'steel'), 'not while deploying');
  Run.beginFight(run);
  if (g.turn !== 'player') Run.enemyMove(run, Engine.makeRng(1));
  const before = run.sanity;
  assert.equal(Run.steelWhy(run), null);
  const ev = Run.useAction(run, 'steel', null);
  assert.ok(ev);
  assert.equal(run.sanity, before - Run.steelCost(run));
  assert.equal(ev.sanityLoss, Run.steelCost(run));
  assert.equal(run.fight.steels, 1);
  assert.equal(Run.useAction(run, 'steel', null), null, 'once a fight');
  assert.match(Run.steelWhy(run), /Steeled/);
  // At or under its cost (and so at zero), no Steel.
  const poor = fightRun(12);
  Run.beginFight(poor);
  if (poor.fight.game.turn !== 'player') Run.enemyMove(poor, Engine.makeRng(1));
  poor.sanity = Run.steelCost(poor);
  assert.match(Run.steelWhy(poor), /more than/);
  assert.equal(Run.useAction(poor, 'steel', null), null);
  poor.sanity = 0;
  assert.ok(Run.steelWhy(poor));
  // The Lantern already draws back every losing attack, for less: no Steel beside it.
  const lit = Run.newRun({ seed: 13 });
  Run.giveRelic(lit, 'lantern');
  const lr = fightRun(13, { relics: lit.relics });
  assert.ok(lr.fight.game.mods.player.lanternBack);
  assert.ok(!lr.fight.game.mods.player.steel);
  assert.ok(!Engine.actionHeld(lr.fight.game, 'player', 'steel'));
});

test('under a quarter of the limit one piece starts the fight shown, never the Volume; at a quarter none', () => {
  let shown = 0;
  for (let seed = 20; seed < 32; seed++) {
    const run = fightRun(seed);
    // fightRun locked the lineup at full sanity: no Shaken.
    assert.ok(!run.fight.game.mods.player.shaken);
    const low = Run.newRun({ seed });
    low.sanity = Math.ceil(low.maxSanity * C.SANITY.shaken) - 1;
    const r2 = fightRun(seed, { sanity: low.sanity });
    assert.ok(Run.shaken(r2));
    assert.ok(r2.fight.game.mods.player.shaken);
    const res = Run.beginFight(r2);
    const e = res.fired.find(x => x.rule === 'shaken');
    assert.ok(e, 'Shaken fired');
    const p = Engine.byId(r2.fight.game, e.ids[0]);
    assert.ok(p.revealed && p.owner === 'player' && p.type !== 'banner');
    assert.match(C.firedText(e, 'player', r2.fight.game), /^Shaken: your nerve fails; the horrors know your /);
    shown++;
    const at = Run.newRun({ seed });
    const r3 = fightRun(seed, { sanity: Math.ceil(at.maxSanity * C.SANITY.shaken) });
    assert.ok(!r3.fight.game.mods.player.shaken, 'at a quarter (rounded up) it holds');
  }
  assert.equal(shown, 12);
});

test('the Mourner feels a Steel’s price, and learns a piece by it', () => {
  const run = fightRun(41);
  Run.beginFight(run);
  run.fight.grief = true;
  if (run.fight.game.turn !== 'player') Run.enemyMove(run, Engine.makeRng(1));
  const hiddenBefore = run.fight.game.pieces.filter(p => p.owner === 'player' && p.alive && !p.revealed).length;
  const ev = Run.useAction(run, 'steel', null);
  assert.ok(ev && ev.grief, 'grief on Steel');
  assert.equal(run.fight.game.pieces.filter(p => p.owner === 'player' && p.alive && !p.revealed).length, hiddenBefore - 1);
});

test('the texts: Rules in force, the firing, the coach, the Lantern beside Steel, and the fight summary', () => {
  const run = fightRun(51);
  const g = run.fight.game;
  const R = C.rulesInForce({ g, startId: run.startId, relics: run.relics, boss: null, act: run.act });
  const line = R.yours.find(x => x.name === 'Steel');
  assert.ok(line && /Once a fight \(E\), for 3 sanity/.test(line.text), JSON.stringify(R.yours));
  assert.ok(C.RULE_TIPS.steel && C.RULE_TIPS.shaken);
  assert.equal(C.RULE_NAMES.steel, 'Steel');
  assert.equal(C.ruleIcon('steel', 'player', []), 'act_steel');
  assert.equal(Engine.ACTIONS.steel.key, 'E');
  const press = C.firedText({ rule: 'steel', side: 'player', ids: [], data: { kind: 'steel' } }, 'player', g);
  assert.match(press, /^Steel: you steel yourself/);
  assert.ok(press.length <= 100);
  const lamp = C.RELICS.lantern.howto;
  assert.match(lamp, /not offered Steel/);
  Run.beginFight(run);
  while (g.phase === 'battle') { if (g.turn === 'player') Run.playerMove(run, require('../js/ai.js').chooseMove(Engine.viewFor(g, 'player'), { rng: Engine.makeRng(g.turnCount) })); else Run.enemyMove(run, Engine.makeRng(g.turnCount + 7)); }
  const sum = Run.endFight(run);
  assert.equal(sum.steels, 0); assert.equal(sum.shaken, false);
});

/* ---------- The bot ---------- */
test('the smart bot weighs Steel on its own worlds, keeps a reserve, and makes the attack it steeled for', () => {
  // A runner of yours in line with a hidden horror three squares off that may be their book, their runner or their
  // 6: a run at it is worth steeling for, since it draws back out of the 6's reach.
  const mk = () => hand([['runner', 6, 3], ['banner', 7, 3], ['major', 7, 6]], [['captain', 3, 3], ['banner', 0, 0], ['runner', 0, 7]], { player: { steel: 1 } });
  const s = mk();
  const run = { mode: 'run', act: 1, sanity: 40, maxSanity: 40, fight: { game: s } };
  const cfg = { samples: 8, depth: 1, width: 4 };
  const core = Players.searchCore(s, Object.assign({}, cfg, { always: true }), Engine.makeRng(3), []);
  const a = Players.steelCall(run, s, Object.assign({}, cfg, { steelPrice: 0 }), core);
  assert.ok(a && a.action.id === 'steel' && a.then && a.then.attack === 'e0', JSON.stringify(a && a.then));
  assert.equal(Players.steelCall(run, s, Object.assign({}, cfg, { steelPrice: 100 }), core), null, 'too dear');
  assert.equal(Players.steelCall(Object.assign({}, run, { sanity: 14 }), s, Object.assign({}, cfg, { steelPrice: 0 }), core), null, 'keeps its reserve');
  assert.equal(Players.steelCall(run, s, Object.assign({}, cfg, { steel: false }), core), null);
  // The search left the real fight as it was.
  assert.ok(!Engine.steeled(s, 'player') && Engine.usesLeft(s, 'player', 'steel') === 1);
  // The player's act steels, then makes that attack.
  const t = mk();
  const truns = { mode: 'run', act: 1, sanity: 40, maxSanity: 40, fight: { game: t } };
  const P = Players.makePlayer('smart', Object.assign({ steelPrice: 0 }, cfg));
  const first = P.act(truns, Engine.makeRng(3), []);
  assert.equal(first.action && first.action.id, 'steel');
  assert.ok(Engine.useAction(t, 'player', 'steel', null));
  const second = P.act(truns, Engine.makeRng(4), []);
  assert.equal(second.move && second.move.attack, 'e0');
  assert.equal(Engine.applyMove(t, second.move).attack.result, 'withdrew');
});

/* ---------- Review fixes: what the report says when Steel goes unused, and Rules in force while it is armed ---------- */
// A descent's fight with a hand-set board in its place, so Run.act and Run.useAction run as they do in play.
function runOn(player, enemy, mods) {
  const run = fightRun(11);
  Run.beginFight(run);
  run.fight.game = hand(player, enemy, { player: Object.assign({ steel: 1 }, mods) });
  return run;
}
test('the report tells a won attack, a trade, another rule’s draw-back and a turn ended by Prod apart', () => {
  // A win: the runner takes the hidden 1.
  let run = runOn([['runner', 4, 3], ['runner', 4, 5], ['banner', 7, 0]], [['captain', 3, 3], ['assassin', 3, 5], ['banner', 0, 0], ['major', 0, 7]]);
  assert.ok(Run.useAction(run, 'steel', null));
  let ev = Run.playerMove(run, { pieceId: 'p1', r: 3, c: 5 });
  assert.equal(ev.attack.result, 'attacker');
  assert.equal(ev.steelSpent, 'won');
  assert.equal(C.steelSpentText(ev.steelSpent), 'Steel spent: the attack won and did not need it.');
  // A trade: the attack lost the piece, and Steel never saves a trade; the report does not say it was not needed.
  run = runOn([['runner', 4, 3], ['banner', 7, 0], ['major', 7, 7]], [['runner', 3, 3], ['banner', 0, 0], ['major', 0, 7]]);
  Run.useAction(run, 'steel', null);
  ev = Run.playerMove(run, { pieceId: 'p0', r: 3, c: 3 });
  assert.equal(ev.attack.result, 'both');
  assert.equal(ev.steelSpent, 'trade');
  assert.equal(C.steelSpentText(ev.steelSpent), 'Steel spent: a trade still trades.');
  // The Planchette draws the seer back before Steel is asked: the report names it.
  run = runOn([['seer', 4, 3], ['banner', 7, 0], ['major', 7, 7]], [['captain', 3, 3], ['banner', 0, 0], ['major', 0, 7]], { planchette: true });
  Run.useAction(run, 'steel', null);
  ev = Run.playerMove(run, { pieceId: 'p0', r: 3, c: 3 });
  assert.equal(ev.attack.result, 'withdrew'); assert.ok(!ev.attack.bySteel);
  assert.equal(ev.steelSpent, 'other'); assert.equal(ev.steelBy, 'planchette');
  assert.equal(C.steelSpentText(ev.steelSpent, ev.steelBy), 'Steel spent: the Bull’s-eye Lantern drew the attack back first.');
  // Steel that saves the attack is not "spent" in the report: the clash says it.
  run = runOn([['runner', 4, 3], ['banner', 7, 0], ['major', 7, 7]], [['captain', 3, 3], ['banner', 0, 0], ['major', 0, 7]]);
  Run.useAction(run, 'steel', null);
  ev = Run.playerMove(run, { pieceId: 'p0', r: 3, c: 3 });
  assert.ok(ev.attack.bySteel); assert.equal(ev.steelSpent, undefined);
  // A quiet move: it lapses with the turn.
  run = runOn([['runner', 4, 3], ['banner', 7, 0], ['major', 7, 7]], [['captain', 3, 3], ['banner', 0, 0], ['major', 0, 7]]);
  Run.useAction(run, 'steel', null);
  ev = Run.playerMove(run, { pieceId: 'p0', r: 5, c: 3 });
  assert.equal(ev.steelSpent, 'turn');
  // Prod uses the turn: the steel lapses, and the action's event says so.
  run = runOn([['sapper', 4, 3], ['banner', 7, 0], ['major', 7, 7]], [['runner', 3, 3], ['banner', 0, 0], ['major', 0, 7]], { prod: 1 });
  const steelEv = Run.useAction(run, 'steel', null);
  assert.equal(steelEv.steelSpent, undefined, 'pressing Steel does not spend it');
  const t = Engine.ACTIONS.prod.targets(Engine.viewFor(run.fight.game, 'player'), 'player')[0];
  ev = Run.useAction(run, 'prod', t);
  assert.ok(ev);
  assert.equal(run.fight.game.turn, 'enemy');
  assert.ok(!Engine.steeled(run.fight.game, 'player'));
  assert.equal(ev.steelSpent, 'turn');
  assert.equal(C.steelSpentText(ev.steelSpent), 'Steel lapses with the turn: no attack came.');
});

test('Rules in force says Steeled while it is armed for this turn, and Spent only once it is gone', () => {
  // The classic rules (combat {}): a quiet move ends the turn. The combat rules (the game's): the turn goes on to its
  // second action, and Steel stays armed until the turn is over (here, End turn).
  for (const combat of [{}, null]) {
    const run = fightRun(11, combat ? { combat } : undefined);
    const g = run.fight.game;
    assert.equal(!!g.mods.player.coord, !combat);
    Run.beginFight(run);
    if (g.turn !== 'player') Run.enemyMove(run, Engine.makeRng(1));
    const text = () => C.rulesInForce({ g, startId: run.startId, relics: run.relics, boss: null, act: run.act }).yours.find(x => x.name === 'Steel').text;
    assert.ok(!/\(Spent\.\)|\(Steeled/.test(text()));
    Run.useAction(run, 'steel', null);
    assert.match(text(), /\(Steeled for this turn\.\)$/);
    assert.ok(!/Spent/.test(text()));
    const p = g.pieces.find(x => x.owner === 'player' && x.alive && Engine.movesFor(g, x).some(m => !m.attack));
    const m = Engine.movesFor(g, p).find(x => !x.attack);
    Run.playerMove(run, { pieceId: p.id, r: m.r, c: m.c });
    if (!combat) {
      // Two actions a turn: the quiet move was the first, so the turn and Steel go on; End turn ends both.
      assert.equal(g.turn, 'player');
      assert.ok(Engine.steeled(g, 'player'));
      assert.match(text(), /\(Steeled for this turn\.\)$/);
      assert.ok(Run.useAction(run, 'endTurn', null));
      assert.equal(g.turn, 'enemy');
    }
    // A quiet move ends the turn (the classic rules), or End turn does (the combat rules): now it is spent.
    assert.ok(!Engine.steeled(g, 'player'));
    assert.match(text(), /\(Spent\.\)$/);
  }
});
