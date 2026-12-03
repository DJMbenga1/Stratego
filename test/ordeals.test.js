'use strict';
/* The masters' ordeals, stage 1 (docs/ORDEALS.md 4.9): the data and the decks, the dealing on its own stream, the
 * saves, the rank hook and the gate hook with its give-way, the owner's four (The Frost, The Looking-Glass, The
 * Pinning, The Turning Glass), the Terrors' hooks as data, and the horrors reading the hooks from their own view.
 * The never-misleading fights are in test/ordeals-honest.test.js. */
const test = require('node:test');
const assert = require('node:assert/strict');
const Engine = require('../js/engine.js');
const Deduce = require('../js/deduce.js');
const AI = require('../js/ai.js');
const C = require('../js/content.js');
const Run = require('../js/run.js');
const K = require('./ai-kit.js');
const { INFO, TYPES } = Engine;
const MOVERS = TYPES.filter(t => INFO[t].mover);
// Built: all 26 (the owner's four in stage 1, the rank, combat, movement and sight ordeals in stages 2 and 3, the
// Drowning Vault and Turncoats in stage 4).
const BUILT = ['frost', 'lookingGlass', 'pinning', 'turningGlass', 'outOfPlace', 'wearyFeet', 'oldHabits', 'brand', 'firstStitch', 'skinForSkin', 'glutton', 'movingDay',
  'wetPowder', 'noRetreat', 'closeQuarters', 'pretender', 'heavyCoat', 'undertow', 'ebb', 'lesserHand', 'candles', 'familyLikeness', 'seenIsSpent', 'rider', 'drowningVault', 'turncoats'];

/* A small position (ai-kit's 6x6, no water) with an ordeal on the player's side, the player to move. */
function ordPos(id, params, player, enemy, opts) {
  opts = opts || {};
  const s = K.position(player, enemy, { mods: opts.mods, turn: opts.turn || 1 });
  s.ordeals = [{ id, params: params || null, side: 'player' }];
  s.mods.player['ord_' + id] = params || true;
  s.turn = opts.turn2 || 'player';
  if (opts.frost) s.memo.player.frost = opts.frost;
  return s;
}

/* ---------- Data ---------- */
test('ordeals: 26 in the pool, a deck of two or three for every master as the design deals them, and every one built has its rule', () => {
  assert.equal(Object.keys(C.ORDEALS).length, 26);
  const decks = { curator: 2, watchman: 2, restorer: 2, lodger: 2, vigil: 2, follower: 2, mourner: 2, unpicker: 3, climber: 2, mothmother: 2, sleeper: 3, mare: 3 };
  for (const [id, n] of Object.entries(decks)) {
    assert.equal(C.BOSSES[id].deck.length, n, id);
    for (const o of C.BOSSES[id].deck) assert.ok(C.ORDEALS[o], `${id}: ${o}`);
  }
  assert.ok(C.BOSSES.vigil.deck.includes('frost') && C.BOSSES.follower.deck.includes('lookingGlass') && C.BOSSES.unpicker.deck.includes('lookingGlass'));
  assert.ok(C.BOSSES.sleeper.deck.includes('turningGlass') && C.BOSSES.mare.deck.includes('pinning'));
  assert.deepEqual(Object.keys(C.ORDEALS).filter(id => C.ORDEALS[id].built).sort(), BUILT.slice().sort());
  for (const id of BUILT) {
    const O = C.ORDEALS[id];
    assert.ok(Engine.RULES[id], id + ' has a rule');
    assert.equal(Engine.RULES[id].mod, 'ord_' + id);
    assert.ok(O.icon && O.name && O.howto && O.weight >= 1 && O.weight <= 3, id);
    assert.equal(O.ease, O.weight, id + ': the first guess for its ease is its weight');
    assert.equal(C.RULE_ICON[id], O.icon);
  }
  // The groups and the exclusions the second draw keeps (docs/ORDEALS.md 2.6).
  assert.ok(C.ORDEAL_GROUPS.gate.includes('frost') && C.ORDEAL_GROUPS.gate.includes('pinning'));
  assert.ok(C.ORDEAL_GROUPS.rankBend.includes('lookingGlass') && C.ORDEAL_GROUPS.rankBend.includes('turningGlass'));
  assert.ok(!Run.ordealPairOk('frost', 'pinning', 'vigil'), 'never two gates');
  assert.ok(!Run.ordealPairOk('lookingGlass', 'turningGlass', 'sleeper'), 'never two rank bends');
  assert.ok(Run.ordealPairOk('lookingGlass', 'frost', 'follower'));
  assert.ok(!Run.ordealPairOk('familyLikeness', 'seenIsSpent', 'sleeper'));
});

test('ordeals: each line is made from the params that run it', () => {
  assert.match(C.ordealLine({ id: 'frost', params: { ranks: 1 } }), /^Each turn one rank of yours is frozen/);
  assert.match(C.ordealLine({ id: 'frost', params: { ranks: 2 } }), /^Each turn two ranks of yours are frozen/);
  assert.match(C.ordealLine({ id: 'pinning', params: { ranks: 2 } }), /^Each turn two ranks of yours are pinned and cannot move \(never your last\); the next two are shown a turn ahead\.$/);
  assert.equal(C.ordealLine({ id: 'turningGlass', params: { n: 5 } }), 'On turns 6 to 10, 16 to 20, 26 to 30 and so on, your ranks fight upside down (7 as 1, 1 as 7); between, as printed.');
  assert.match(C.ordealLine({ id: 'turningGlass', params: { n: 4 } }), /^On turns 5 to 8, 13 to 16, 21 to 24 and so on/);
  assert.match(C.ordealLine({ id: 'lookingGlass' }), /7 as 1, 6 as 2, 5 as 3, 3 as 5, 2 as 6, 1 as 7\. Each keeps its work\./);
  // A gate adds its give-way line; a rank bend does not.
  assert.deepEqual(C.ordealLines([{ id: 'frost', params: { ranks: 1 } }]).slice(1), [C.GIVE_WAY]);
  assert.equal(C.ordealLines([{ id: 'lookingGlass' }]).length, 1);
});

/* ---------- Dealing ---------- */
test('dealing: one built ordeal of each dealt master\'s deck, on a stream of its own, never twice in a descent', () => {
  const seen = { 3: new Set(), 4: new Set(), 5: new Set(), 6: new Set() };
  for (let seed = 1; seed <= 300; seed++) {
    const run = Run.newRun({ seed });
    const again = Run.newRun({ seed });
    assert.deepEqual(again.ordeals, run.ordeals, 'the same seed deals the same ordeals');
    assert.deepEqual(again.map, run.map);
    // The deal draws nothing from the run's own dice: the map, the rooms and the fights are as they were.
    const before = run.rngState;
    assert.deepEqual(Run.dealOrdeals(run), run.ordeals);
    assert.equal(run.rngState, before);
    const firsts = [];
    for (const act of Object.keys(C.BOSS_POOL)) {
      const d = run.ordeals[act], b = C.BOSSES[run.bosses[act]];
      assert.equal(d.boss, run.bosses[act]);
      if (d.id) { assert.ok(b.deck.includes(d.id) && C.ORDEALS[d.id].built, `${seed} floor ${act}`); firsts.push(d.id); if (seen[act]) seen[act].add(d.id); }
      else assert.ok(!b.deck.some(id => C.ORDEALS[id].built && !firsts.includes(id)), `${seed} floor ${act}: a built ordeal was left undealt`);
      // The second (a Terrors hook): never the first's group, never one dealt before.
      if (d.second) { assert.ok(Run.ordealPairOk(d.id, d.second, run.bosses[act])); assert.ok(!firsts.includes(d.second) || d.second !== d.id); }
    }
    assert.equal(new Set(firsts).size, firsts.length, 'no ordeal twice in one descent');
    // Every deck is built (stage 4), so every master deals one.
    for (const act of Object.keys(C.BOSS_POOL)) assert.ok(run.ordeals[act].id, `${seed} floor ${act} has an ordeal`);
    if (run.ordeals[3].id === 'lookingGlass' && run.bosses[4] === 'unpicker') assert.notEqual(run.ordeals[4].id, 'lookingGlass', 'the Looking-Glass is not dealt twice');
  }
  assert.deepEqual([...seen[3]].sort(), ['frost', 'lookingGlass', 'noRetreat', 'wetPowder']);
  assert.deepEqual([...seen[5]].sort(), ['candles', 'ebb', 'lesserHand', 'turncoats']);
  assert.deepEqual([...seen[6]].sort(), ['drowningVault', 'familyLikeness', 'pinning', 'rider', 'seenIsSpent', 'turningGlass']);
  assert.deepEqual([...seen[4]].sort(), ['closeQuarters', 'heavyCoat', 'lookingGlass', 'pretender', 'undertow']);
  // A floor's master set by hand (a test, the bot) is dealt for afresh, from its own deck.
  const run = Run.newRun({ seed: 5 });
  run.bosses[3] = 'vigil';
  assert.ok(C.BOSSES.vigil.deck.includes(Run.ordealsFor(run, 3)[0].id));
  run.bosses[3] = 'follower';
  assert.ok(C.BOSSES.follower.deck.includes(Run.ordealsFor(run, 3)[0].id));
});

test('a master with an ordeal: its asleep twists go, its doctrine and wake stay; a master with none keeps its old twist', () => {
  const run = Run.newRun({ seed: 2 });
  run.bosses[3] = 'vigil'; run.ordeals[3] = { id: 'frost', second: null, boss: 'vigil' };
  const p = Run.masterPlan(run, 3);
  assert.deepEqual(p.twists, [], 'the hymn every 4th turn is gone');
  assert.deepEqual(p.wake.asleep, []);
  assert.equal(p.ordeals[0].id, 'frost');
  const lines = Run.masterRules(run, 3);
  assert.match(lines[0], /^Ordeal: The Frost\. Each turn one rank/);
  assert.equal(lines[1], C.GIVE_WAY);
  assert.ok(!lines.some(l => /^Asleep:/.test(l)), 'no Asleep line');
  assert.ok(lines.some(l => /^Wakes when half its/.test(l)), 'one line for the wake');
  // Stage 4 retired every asleep twist: a master that somehow brings no ordeal has none to fall back on, and its box
  // has no Asleep line either; only the Climber's clock, a condition, stays.
  run.bosses[1] = 'watchman'; run.ordeals[1] = { id: null, second: null, boss: 'watchman' };
  const w = Run.masterPlan(run, 1);
  assert.deepEqual(w.ordeals, []);
  assert.deepEqual(w.twists, []);
  for (const id of Object.keys(C.BOSSES)) assert.deepEqual((C.BOSSES[id].twists || []).map(t => t.kind).filter(k => k !== 'timer'), [], id + ' keeps no asleep twist');
  assert.deepEqual(C.BOSSES.climber.twists, [{ kind: 'timer' }]);
  // Light Sleepers, a reserve, brings the Turning Glass a turn sooner. Shipped Terror 3 seals it instead.
  const d3 = Run.newRun({ seed: 2, bot: true, reserves: ['lightSleepers'] });
  d3.bosses[6] = 'sleeper'; d3.ordeals[6] = { id: 'turningGlass', second: null, boss: 'sleeper' };
  assert.deepEqual(Run.ordealsFor(d3, 6)[0].params, { n: 4 });
  const sealed = Run.newRun({ seed: 2, terror: 3 });
  sealed.bosses[6] = 'sleeper'; sealed.ordeals[6] = { id: 'turningGlass', second: 'familyLikeness', boss: 'sleeper' };
  assert.equal(Run.ordealsFor(sealed, 6)[0].sealed, true);
  assert.equal(Run.ordealsFor(sealed, 6).length, 1, 'the second ordeal waits for Terror 5');
  // The fight carries it: the lineup's preview, the locked game, and the flag its rule is held by.
  const f = K.fightRun(11, { floor: 3, kind: 'boss', boss: 'vigil' });
  assert.equal(f.fight.ordeals[0].id, 'frost');
  assert.equal(f.fight.text, C.BOSSES.vigil.text);
  assert.ok(Run.previewGame(f).mods.player.ord_frost);
  Run.lockLineup(f);
  assert.deepEqual(f.fight.game.ordeals, [{ id: 'frost', params: { ranks: 1 }, side: 'player' }]);
  assert.deepEqual(f.fight.game.twists, []);
  Run.beginFight(f);
  assert.equal(f.fight.game.memo.player.frost.now.length, 1, 'a rank frozen from the first move');
});

test('the host: an ordeal eases it (hidden), and under the Looking-Glass a lineup is priced at the rank it fights at', () => {
  const LG = [{ id: 'lookingGlass' }];
  const u = type => ({ type, quirks: [] });
  assert.equal(Run.unitStrength(u('warlord'), LG), Engine.STRENGTH.assassin, 'a 7 fights as a 1');
  assert.equal(Run.unitStrength(u('assassin'), LG), Engine.STRENGTH.warlord, 'a 1 fights as a 7');
  assert.equal(Run.unitStrength(u('runner'), LG), Engine.STRENGTH.captain);
  assert.equal(Run.unitStrength(u('major'), LG), Engine.STRENGTH.major, 'the 4s are unchanged');
  assert.equal(Run.unitStrength(u('mine'), LG), C.TRAP_STRENGTH);
  assert.equal(Run.unitStrength(u('warlord'), [{ id: 'frost' }]), Engine.STRENGTH.warlord, 'the Frost prices as printed');
  assert.equal(Run.ordealEase([{ id: 'frost' }]), 2);
  assert.equal(Run.ordealEase([{ id: 'pinning' }, { id: 'turningGlass' }]), 6);
  // The same lineup meets less with the ordeal than without it.
  const run = K.fightRun(21, { floor: 3, kind: 'boss', boss: 'vigil' });
  const withIt = Run.hostFor(run), ords = run.fight.ordeals;
  run.fight.ordeals = [];
  const without = Run.hostFor(run);
  run.fight.ordeals = ords;
  const weigh = a => Object.entries(a).reduce((n, [t, k]) => n + (Engine.STRENGTH[t] || 0) * k, 0);
  assert.ok(weigh(withIt) <= weigh(without));
  // A 1-and-2 lineup meets more under the Looking-Glass than the same lineup does at printed ranks.
  const lgRun = K.fightRun(21, { floor: 3, kind: 'boss', boss: 'follower' });
  for (const t of ['assassin', 'martyr', 'runner', 'seer', 'assassin', 'runner']) Run.addUnit(lgRun, t);
  const small = lgRun.army.filter(x => INFO[x.type].mover && INFO[x.type].rank <= 2).map(x => x.uid).slice(0, 8);
  assert.ok(Run.fieldWeight(lgRun, small.map(id => lgRun.army.find(x => x.uid === id)), LG) > Run.fieldWeight(lgRun, small.map(id => lgRun.army.find(x => x.uid === id))));
});

/* ---------- The Frost and the Pinning ---------- */
test('the Frost: a bag of the living ranks, each frozen once a round of draws; a frozen piece cannot move or attack and defends as ever', () => {
  const army = { warlord: 1, captain: 1, colonel: 1, major: 2, sapper: 2, runner: 2, seer: 1, assassin: 1, martyr: 1, mine: 2, banner: 1 };
  const g = Engine.createGame(Object.assign({}, Engine.BOARDS.f1a, { armies: { player: army, enemy: army }, seed: 7, ordeals: [{ id: 'frost', params: { ranks: 1 }, side: 'player' }] }));
  const rng = Engine.makeRng(3);
  for (const side of ['player', 'enemy']) Engine.placeArmy(g, side, AI.chooseSetup(g, side, rng));
  Engine.startBattle(g);
  const nows = [];
  for (let i = 0; i < 14 && g.phase === 'battle'; i++) {
    const side = g.turn;
    if (side === 'player') {
      const f = g.memo.player.frost;
      nows.push(f.now[0]);
      // Every legal move is of an unfrozen rank, and the view agrees with the engine.
      const moves = Engine.legalMoves(g, 'player');
      assert.ok(moves.length);
      for (const m of moves) { const p = Engine.byId(g, m.pieceId); assert.ok(INFO[p.type].rank !== f.now[0], 'a frozen piece moved'); }
      assert.deepEqual(Engine.legalMoves(Engine.viewFor(g, 'player'), 'player'), moves);
      // A frozen piece still has its raw moves (it is the gate that holds it), and an enemy may attack it.
      const frozen = g.pieces.find(p => p.owner === 'player' && p.alive && INFO[p.type].mover && INFO[p.type].rank === f.now[0] && Engine.rawMoves(g, p).length);
      if (frozen) assert.deepEqual(Engine.movesFor(g, frozen), []);
    }
    const ms = Engine.legalMoves(g, side).filter(m => !m.attack);
    Engine.applyMove(g, ms[Math.floor(rng() * ms.length)]);
  }
  // Seven living ranks: the first seven turns freeze each once.
  assert.deepEqual(nows.slice(0, 7).slice().sort(), [1, 2, 3, 4, 5, 6, 7]);
  assert.equal(new Set(nows.slice(7, 14)).size, nows.slice(7, 14).length);
  // The bag is in no view.
  for (const side of ['player', 'enemy']) { const v = Engine.viewFor(g, side); assert.ok(!('ordealBag' in v)); assert.ok(!('ruleRng' in v)); }
  // A frozen defender: the fight is the plain one (the Frost bends no rank).
  const s = ordPos('frost', { ranks: 1 }, [{ type: 'captain', r: 3, c: 2 }, { type: 'banner', r: 5, c: 0 }], [{ type: 'major', r: 2, c: 2 }, { type: 'banner', r: 0, c: 0 }], { frost: { now: [6], next: [4] }, turn2: 'enemy' });
  const ev = Engine.applyMove(s, { pieceId: Engine.pieceAt(s, 2, 2).id, r: 3, c: 2 });
  assert.equal(ev.attack.result, 'defender', 'a frozen 6 defends as a 6');
});

test('the Frost: never your last rank; a rank with no living mover leaves the bag; the Pinning pins two, and one with two left', () => {
  const one = ordPos('frost', { ranks: 1 }, [{ type: 'runner', r: 4, c: 0 }, { type: 'seer', r: 4, c: 2 }, { type: 'banner', r: 5, c: 0 }], [{ type: 'major', r: 0, c: 3 }, { type: 'banner', r: 0, c: 0 }]);
  Engine.fire(one, 'fightStart', { side: 'player' });
  assert.deepEqual(one.memo.player.frost, { now: [], next: [] }, 'both 2s are one rank: the last');
  const pin = ordPos('pinning', { ranks: 2 }, [{ type: 'runner', r: 4, c: 0 }, { type: 'major', r: 4, c: 2 }, { type: 'banner', r: 5, c: 0 }], [{ type: 'major', r: 0, c: 3 }, { type: 'banner', r: 0, c: 0 }]);
  Engine.fire(pin, 'fightStart', { side: 'player' });
  assert.equal(pin.memo.player.frost.now.length, 1, 'with two ranks left, one is pinned');
  const three = ordPos('pinning', { ranks: 2 }, [{ type: 'runner', r: 4, c: 0 }, { type: 'major', r: 4, c: 2 }, { type: 'captain', r: 4, c: 4 }, { type: 'banner', r: 5, c: 0 }], [{ type: 'major', r: 0, c: 3 }, { type: 'banner', r: 0, c: 0 }]);
  Engine.fire(three, 'fightStart', { side: 'player' });
  assert.equal(three.memo.player.frost.now.length, 2);
  assert.equal(three.memo.player.frost.next.length, 2);
  // The 6 falls: the next turn's ranks are of what lives, made up from the bag.
  three.memo.player.frost = { now: [4], next: [6, 2] };
  Engine.byId(three, three.pieces.find(p => p.type === 'captain').id).alive = false;
  three.turn = 'enemy';
  Engine.fire(three, 'turnEnd', { side: 'enemy' });
  assert.ok(three.memo.player.frost.now.includes(2) && !three.memo.player.frost.now.includes(6));
  assert.equal(three.memo.player.frost.now.length, 1, 'two ranks live: one is pinned');
});

test('the Frost: a hidden piece that moves is not of the frozen rank (movement evidence the card shows); none against the Asylum', () => {
  const pl = [{ type: 'captain', r: 4, c: 1 }, { type: 'runner', r: 4, c: 3 }, { type: 'banner', r: 5, c: 0 }];
  const en = [{ type: 'major', r: 0, c: 3 }, { type: 'banner', r: 0, c: 0 }];
  const s = ordPos('frost', { ranks: 1 }, pl, en, { frost: { now: [6], next: [2] } });
  const run = s.pieces.find(p => p.type === 'runner');
  Engine.applyMove(s, { pieceId: run.id, r: 3, c: 3 });
  assert.deepEqual(s.ruled.enemy[run.id], ['captain']);
  assert.deepEqual(s.ruledWhy.enemy[run.id], [{ rule: 'frost', out: ['captain'], data: { ranks: [6] } }]);
  C.setParty('grandarmy');
  assert.equal(C.ruledLine('player', s.ruledWhy.enemy[run.id][0]), `Moved while ${C.rankWords(6)} were frozen: not a 6.`);
  // The horrors' marks take it; the player's own view holds none of it.
  const ev = Engine.viewFor(s, 'enemy');
  assert.deepEqual(ev.ruled[run.id], ['captain']);
  assert.ok(!Deduce.ofView(ev).pieces[run.id].cands.includes('captain'));
  assert.deepEqual(Engine.viewFor(s, 'player').ruled, {});
  // Unreadable (the Asylum): nothing.
  const a = ordPos('frost', { ranks: 1 }, pl, en, { frost: { now: [6], next: [2] }, mods: { player: { unreadable: true } } });
  const ar = a.pieces.find(p => p.type === 'runner');
  Engine.applyMove(a, { pieceId: ar.id, r: 3, c: 3 });
  assert.equal(a.ruled.enemy[ar.id], undefined);
  // A trade keeps only what is true of every piece that may have traded.
  const t = ordPos('frost', { ranks: 1 }, pl, en);
  const [x, y] = t.pieces.filter(p => p.owner === 'player' && p.type !== 'banner');
  Engine.learnRuled(t, 'enemy', x.id, ['captain', 'colonel'], { rule: 'frost' });
  Engine.learnRuled(t, 'enemy', y.id, ['captain'], { rule: 'frost' });
  Engine.trade(t, 'player', x.id, y.id, [x.id, y.id], 'sleight');
  assert.deepEqual(t.ruled.enemy[x.id], ['captain']);
  assert.deepEqual(t.ruled.enemy[y.id], ['captain']);
  // A forgotten piece (a rising, a shuffle, a re-hiding) keeps nothing.
  Engine.forget(t, [x.id]);
  assert.equal(t.ruled.enemy[x.id], undefined);
});

test('the Frost: a face of the frozen rank that moves breaks; the Burglars\' masksHold keeps it and the marks drop the evidence first', () => {
  const pl = [{ type: 'major', r: 4, c: 1 }, { type: 'captain', r: 4, c: 3 }, { type: 'banner', r: 5, c: 0 }];
  const en = [{ type: 'major', r: 0, c: 3 }, { type: 'banner', r: 0, c: 0 }];
  const s = ordPos('frost', { ranks: 1 }, pl, en, { frost: { now: [6], next: [2] } });
  const maj = s.pieces.find(p => p.type === 'major');
  maj.mask = 'captain';
  const ev = Engine.applyMove(s, { pieceId: maj.id, r: 3, c: 1 });
  assert.ok(ev.notes.some(n => n.kind === 'maskBroken' && n.id === maj.id), 'a frozen face that moves breaks');
  assert.equal(maj.mask, null);
  const h = ordPos('frost', { ranks: 1 }, pl, en, { frost: { now: [6], next: [2] }, mods: { player: { masksHold: true } } });
  const hm = h.pieces.find(p => p.type === 'major');
  hm.mask = 'captain';
  Engine.applyMove(h, { pieceId: hm.id, r: 3, c: 1 });
  assert.equal(hm.mask, 'captain', 'masksHold keeps the face');
  // The face stands as a face known from the start, as it does through a long move today: the marks read the face,
  // and the evidence the move gave waits on the piece for the day the face comes off.
  const d = Deduce.ofView(Engine.viewFor(h, 'enemy'));
  assert.deepEqual(d.pieces[hm.id].cands, ['captain'], 'the face is kept');
  assert.deepEqual(h.ruled.enemy[hm.id], ['captain']);
  hm.mask = null;
  const d2 = Deduce.ofView(Engine.viewFor(h, 'enemy'));
  assert.ok(!d2.pieces[hm.id].cands.includes('captain') && d2.pieces[hm.id].cands.includes('major'), 'and once it comes off, the evidence holds and is true');
});

test('the Frost gives way (D-lapse): with every move frozen, the move is free, the log says so, and the horrors learn what could not move, never the truth', () => {
  // The 6 is frozen; the runner is boxed in by its own trap and book: only the 6 could move at all.
  const pl = [{ type: 'captain', r: 4, c: 0 }, { type: 'runner', r: 5, c: 5 }, { type: 'mine', r: 4, c: 5 }, { type: 'banner', r: 5, c: 4 }];
  const en = [{ type: 'major', r: 0, c: 3 }, { type: 'banner', r: 0, c: 0 }];
  const s = ordPos('frost', { ranks: 1 }, pl, en, { frost: { now: [6], next: [2] } });
  assert.ok(Engine.gatesLapse(s, 'player'));
  const moves = Engine.legalMoves(s, 'player');
  assert.ok(moves.length && moves.every(m => Engine.byId(s, m.pieceId).type === 'captain'));
  assert.deepEqual(Engine.legalMoves(Engine.viewFor(s, 'player'), 'player'), moves, 'the view gives way the same');
  const cap = s.pieces.find(p => p.type === 'captain');
  const ev = Engine.applyMove(s, { pieceId: cap.id, r: 3, c: 0 });
  assert.deepEqual(ev.lapsed, ['frost']);
  assert.ok(ev.fired.some(e => e.rule === 'frost' && e.data.kind === 'lapse'));
  assert.match(C.firedText(ev.fired.find(e => e.rule === 'frost'), 'player'), /^The frost gives way/);
  // What the give-way showed: the 6 had a free square, so it is no other kind; the boxed runner, nothing.
  assert.deepEqual(s.ruled.enemy[cap.id].slice().sort(), MOVERS.filter(t => t !== 'captain').sort());
  assert.equal(s.ruled.enemy[s.pieces.find(p => p.type === 'runner').id], undefined);
  assert.ok(!(s.ruled.enemy[cap.id] || []).includes('captain'), 'the truth is never excluded');
  assert.match(C.ruledLine('player', s.ruledWhy.enemy[cap.id][0]), /^The frost gave way, and it could not move/);
  // The fight never ends stuck because of it, and on an even turn nothing is sure (a piece may be resting).
  const e = ordPos('frost', { ranks: 1 }, pl, en, { frost: { now: [6], next: [2] }, turn: 2 });
  Engine.applyMove(e, { pieceId: e.pieces.find(p => p.type === 'captain').id, r: 3, c: 0 });
  assert.deepEqual(e.ruled.enemy, {});
});

test('the Frost and Forward!: each move under the freeze; a second move only frozen pieces could make lapses, and never gives way', () => {
  const pl = [{ type: 'captain', r: 4, c: 0 }, { type: 'runner', r: 4, c: 3 }, { type: 'banner', r: 5, c: 0 }];
  const en = [{ type: 'major', r: 0, c: 3 }, { type: 'banner', r: 0, c: 0 }];
  const s = ordPos('frost', { ranks: 1 }, pl, en, { frost: { now: [6], next: [2] }, mods: { player: { forward: 1 } } });
  Engine.fillUses(s);
  assert.ok(!Engine.canForward(s, 'player'), 'two pieces that can move are needed, and the 6 is frozen');
  // A frozen piece may still trade: Sleight is not a move.
  const b = ordPos('frost', { ranks: 1 }, [{ type: 'captain', r: 4, c: 0 }, { type: 'runner', r: 4, c: 3 }, { type: 'major', r: 5, c: 3 }, { type: 'banner', r: 5, c: 0 }], en, { frost: { now: [6], next: [2] }, mods: { player: { sleight: 1 } } });
  Engine.fillUses(b);
  const [c6, m4] = [b.pieces.find(p => p.type === 'captain'), b.pieces.find(p => p.type === 'major')];
  assert.ok(Engine.sleight(b, 'player', c6.id, m4.id), 'a frozen piece may still trade');
});

/* ---------- The Looking-Glass and the Turning Glass ---------- */
// What each fight should be with the player's ranks upside down, written by hand from the printed line.
function expectFlip(att, def, attFlip, defFlip, defTiesWin) {
  const R = (t, f) => (f ? 8 - INFO[t].rank : INFO[t].rank);
  if (def === 'banner') return 'capture';
  if (def === 'mine') return att === 'sapper' ? 'attacker' : att === 'martyr' ? 'both' : 'defender';   // a martyr takes a trap with it, as ever
  const ra = R(att, attFlip), rd = R(def, defFlip);
  // The strike (a 1 of the assassin kind on a piece that fights at 7 or more) wins, and a martyr struck still drags.
  let r = att === 'assassin' && rd >= 7 ? 'attacker' : ra > rd ? 'attacker' : ra < rd ? 'defender' : 'both';
  if (r === 'both' && defTiesWin) r = 'defender';
  if (r === 'defender' && att === 'martyr') r = 'both';
  if (r === 'attacker' && def === 'martyr') r = 'both';
  return r;
}
test('the Looking-Glass: every pair of kinds, attacking and defending, fights at the flipped ranks; each rank keeps its work', () => {
  const s = ordPos('lookingGlass', null, [{ type: 'major', r: 3, c: 2 }, { type: 'banner', r: 5, c: 0 }], [{ type: 'major', r: 2, c: 2 }, { type: 'banner', r: 0, c: 0 }]);
  const me = s.pieces.find(p => p.owner === 'player' && p.type === 'major'), it = s.pieces.find(p => p.owner === 'enemy' && p.type === 'major');
  for (const a of MOVERS) for (const d of TYPES) {
    me.type = a; it.type = d;
    assert.equal(Engine.outcome(a, d, Engine.fightOpts(s, me, it)), expectFlip(a, d, true, false), `yours ${a} attacks ${d}`);
    if (INFO[d].mover) {
      me.type = d; it.type = a;
      assert.equal(Engine.outcome(a, d, Engine.fightOpts(s, it, me)), expectFlip(a, d, false, true), `theirs ${a} attacks your ${d}`);
    }
  }
  // The strike: a Whisperer that attacks your 7 (fighting as 1) ties; one that attacks your 1 (fighting as 7) strikes.
  me.type = 'warlord'; it.type = 'assassin';
  assert.equal(Engine.outcome('assassin', 'warlord', Engine.fightOpts(s, it, me)), 'both');
  me.type = 'assassin';
  assert.equal(Engine.outcome('assassin', 'assassin', Engine.fightOpts(s, it, me)), 'attacker');
  // The rank hook reads only the kind: the same table on either view, for a hypothesised kind.
  const v = Engine.viewFor(s, 'enemy');
  for (const t of MOVERS) assert.equal(Engine.rankOf(v, v.pieces.find(p => p.id === me.id), t), 8 - INFO[t].rank);
  // The Unpicker: its 7 wins ties, your martyr (as 7) loses the tie and drags it down; your 1 strikes first.
  const u = ordPos('lookingGlass', null, [{ type: 'martyr', r: 3, c: 2 }, { type: 'banner', r: 5, c: 0 }], [{ type: 'warlord', r: 2, c: 2 }, { type: 'banner', r: 0, c: 0 }], { mods: { enemy: { warlordTies: true } } });
  const mm = u.pieces.find(p => p.type === 'martyr'), ww = u.pieces.find(p => p.type === 'warlord');
  assert.equal(Engine.explain('martyr', 'warlord', Engine.fightOpts(u, mm, ww)).result, 'both');
  mm.type = 'assassin';
  assert.equal(Engine.outcome('assassin', 'warlord', Engine.fightOpts(u, mm, ww)), 'attacker');
  // A runner fighting as 6 still flies.
  mm.type = 'runner';
  assert.ok(Engine.movesFor(u, mm).some(m => Math.abs(m.r - mm.r) > 1 || Math.abs(m.c - mm.c) > 1) || Engine.stepReach(u.mods.player, 'runner') === 99);
});

test('the Turning Glass: as printed on turns 1 to 5, upside down on 6 to 10, back on 11; the log says when it turns', () => {
  const s = ordPos('turningGlass', { n: 5 }, [{ type: 'warlord', r: 3, c: 2 }, { type: 'banner', r: 5, c: 0 }], [{ type: 'colonel', r: 2, c: 2 }, { type: 'banner', r: 0, c: 0 }]);
  const w = s.pieces.find(p => p.type === 'warlord'), c = s.pieces.find(p => p.type === 'colonel');
  const at = t => { s.turnCount = t; return Engine.outcome('warlord', 'colonel', Engine.fightOpts(s, w, c)); };
  assert.equal(at(1), 'attacker'); assert.equal(at(5), 'attacker');
  assert.equal(at(6), 'defender', 'a 7 fighting as 1'); assert.equal(at(10), 'defender');
  assert.equal(at(11), 'attacker'); assert.equal(at(16), 'defender');
  assert.equal(Engine.rankOf(s, w, 'warlord'), 1);
  s.turnCount = 5; s.turn = 'enemy';
  const ev = { fired: [] };
  Engine.withEvent(s, ev, () => Engine.fire(s, 'turnEnd', { side: 'enemy' }));
  const e = ev.fired.find(x => x.rule === 'turningGlass');
  assert.ok(e && e.data.kind === 'turned');
  assert.match(C.firedText(e, 'player'), /^The glass turns: your ranks fight upside down/);
  // The bar's state counts down to the turn.
  s.turnCount = 3; s.phase = 'battle';
  assert.equal(C.ordealState({ id: 'turningGlass', params: { n: 5 } }, s), 'The glass turns on turn 6 (in 3 turns).');
  s.turnCount = 7;
  assert.equal(C.ordealState({ id: 'turningGlass', params: { n: 5 } }, s), 'Turned: your ranks fight upside down until turn 10.');
});

/* ---------- The horrors read the hooks from their own view ---------- */
test('the AI: its threat model holds a kind your next turn freezes; it reads fighting ranks through the engine', () => {
  const pl = [{ type: 'captain', r: 3, c: 2 }, { type: 'warlord', r: 5, c: 5 }, { type: 'banner', r: 5, c: 0 }];
  const en = [{ type: 'major', r: 2, c: 2, shown: true }, { type: 'banner', r: 0, c: 0 }];
  const s = ordPos('pinning', { ranks: 2 }, pl, en, { frost: { now: [], next: [] }, turn2: 'enemy' });
  const view = () => Engine.viewFor(s, 'enemy');
  const maj = s.pieces.find(p => p.owner === 'enemy' && p.type === 'major');
  const t0 = AI.threatOn(view(), AI.beliefs(view()), 'major', maj.r, maj.c, null, false);
  assert.ok(t0 > 0);
  s.memo.player.frost = { now: [], next: [7, 6] };
  const t1 = AI.threatOn(view(), AI.beliefs(view()), 'major', maj.r, maj.c, null, false);
  assert.equal(t1, 0, 'only a 6 or a 7 beats its 4, and both are pinned on your next turn');
  // The AI's own fight table (its halves) agrees with the engine under the Looking-Glass, for every pair.
  const g = ordPos('lookingGlass', null, [{ type: 'runner', r: 3, c: 2 }, { type: 'banner', r: 5, c: 0 }], [{ type: 'colonel', r: 2, c: 2 }, { type: 'banner', r: 0, c: 0 }], { turn2: 'enemy' });
  const ev = Engine.viewFor(g, 'enemy'), att = ev.pieces.find(p => p.type === 'colonel'), def = ev.pieces.find(p => p.owner === 'player' && p.r === 3);
  for (const d of MOVERS) {
    const want = Engine.outcome('colonel', d, Engine.fightOpts(ev, att, def, { attType: 'colonel', defType: d }));
    assert.equal(want, expectFlip('colonel', d, false, true), d);
  }
  const m = AI.chooseMove(ev, { rng: Engine.makeRng(1) });
  assert.ok(m && Engine.legalMoves(g, 'enemy').some(x => x.pieceId === m.pieceId && x.r === m.r && x.c === m.c));
});

/* ---------- Saves and the Terrors' hooks ---------- */
test('saves: version 7; a version 6 save is dealt its ordeals on its own stream, a fight under way keeps none, unknown ids are dropped', () => {
  assert.equal(Run.VERSION, 13);   // 13 since the Terrors (docs/TERRORS.md 14)
  const run = K.fightRun(31, { floor: 3, kind: 'boss', boss: 'vigil' });
  Run.lockLineup(run); Run.beginFight(run);
  const v6 = JSON.parse(JSON.stringify(run));
  v6.version = 6; delete v6.ordeals; delete v6.ordealSeed; delete v6.fight.ordeals;
  v6.fight.game.ordeals = []; delete v6.fight.game.mods.player.ord_frost; delete v6.fight.game.memo.player.frost;
  delete v6.fight.game.ruled; delete v6.fight.game.ruledWhy; delete v6.fight.game.ordealBag;
  Run.sanitize(v6);
  assert.equal(v6.version, Run.VERSION);
  assert.ok(v6.ordeals && v6.ordealSeed > 0);
  assert.deepEqual(JSON.parse(JSON.stringify(Run.sanitize(JSON.parse(JSON.stringify(v6))).ordeals)), v6.ordeals, 'the migrated deal is kept');
  assert.deepEqual(v6.fight.ordeals, [], 'the fight under way keeps none');
  // It resumes: the player moves, with no ordeal in its game.
  const mv = Engine.legalMoves(v6.fight.game, 'player')[0];
  if (v6.fight.game.turn === 'player') assert.ok(Run.playerMove(v6, mv));
  // An id this build does not know is dropped wherever a screen looks it up.
  const bad = JSON.parse(JSON.stringify(run));
  bad.ordeals[3] = { id: 'noSuchOrdeal', second: 'alsoNone', boss: 'vigil' };
  bad.fight.ordeals.push({ id: 'noSuchOrdeal' });
  Run.sanitize(bad);
  assert.equal(bad.ordeals[3].id, null);
  assert.equal(bad.ordeals[3].second, null);
  assert.ok(bad.fight.ordeals.every(o => C.ORDEALS[o.id]));
  // A save and reload mid-fight plays on the same: the memo, the bag and what was learned ride in the game.
  const g = run.fight.game, copy = JSON.parse(JSON.stringify(g));
  const pm = Engine.legalMoves(g, g.turn)[0];
  Engine.applyMove(g, pm); Engine.applyMove(copy, pm);
  assert.deepEqual(copy, JSON.parse(JSON.stringify(g)));
});

test('the Terrors\' hooks (built as data, off until the Terrors pass): a second ordeal, sealed until the battle begins', () => {
  assert.deepEqual(C.ORDEAL_TERRORS, { seal: 3, second: 5 });
  let run = null;
  for (let seed = 1; seed < 80 && !run; seed++) { const r = Run.newRun({ seed }); if (r.ordeals[3].id && r.ordeals[3].second) run = r; }
  assert.ok(run, 'a descent with a second ordeal dealt for Floor III');
  assert.equal(Run.ordealsFor(run, 3).length, 1, 'off by default');
  const two = Run.ordealsFor(run, 3, { second: true, sealed: true });
  assert.equal(two.length, 2);
  assert.ok(two.every(o => o.sealed));
  assert.match(C.ordealLines(two)[0], /^Ordeal: sealed until the battle begins/);
  // A run with a Terror (the Terrors pass's run.terror) switches them on.
  run.terror = 5;
  assert.equal(Run.ordealsFor(run, 3).length, 2);
  run.terror = 3;
  assert.ok(Run.ordealsFor(run, 3).every(o => o.sealed));
  // The harsh forms are data: the Frost freezes two.
  assert.deepEqual(Run.ordealsFor(run, 3, { harsh: true }).find(o => o.id === 'frost' || o.id === 'lookingGlass').params, C.ORDEALS[run.ordeals[3].id].harsh || null);
  // Sealed in the lineup, open as the battle begins (Terror 5 brings the second, sealed too under Terror 3).
  run.terror = 5;
  run.act = 3; run.newFloor = false; run.pos = run.map.rows[2][0].id; Run.enterNode(run, run.map.rows[3][0].id);
  assert.ok(run.fight.ordeals.every(o => o.sealed));
  assert.deepEqual(Run.ordealsShown(run), []);
  Run.lockLineup(run); Run.beginFight(run);
  assert.ok(run.fight.ordeals.every(o => !o.sealed));
  assert.equal(Run.ordealsShown(run).length, 2);
});

test('Fight rules and the box: the ordeal heads the horrors\' rules with its plaque and its live state', () => {
  const run = K.fightRun(41, { floor: 3, kind: 'boss', boss: 'vigil', ordeal: 'frost' });
  Run.lockLineup(run); Run.beginFight(run);
  const g = run.fight.game;
  const R = C.rulesInForce({ g, startId: run.startId, relics: run.relics, boss: C.BOSSES.vigil, act: 3 });
  assert.equal(R.theirs[0].name, 'Ordeal: The Frost');
  assert.equal(R.theirs[0].icon, 'o_frost');
  assert.match(R.theirs[0].text, /\(Frozen: your .+\. Next: your .+\.\)$/);
  assert.equal(R.theirs[1].text, C.GIVE_WAY);
  assert.ok(!R.theirs.slice(2).some(x => /^Ordeal:/.test(x.text)), 'told once');
  assert.match(C.ordealState({ id: 'frost' }, g), /^Frozen: your /);
  // The plaques and the Frost's markers are drawn.
  global.self = global;
  require('../js/art-icons.js');
  for (const k of ['o_frost', 'o_pinning', 'o_lookingGlass', 'o_turningGlass', 'o_sealed', 'mk_rime', 'mk_rime_next']) {
    const sp = global.FD.SpriteData[k];
    assert.ok(sp && sp.rows.length === sp.h && sp.rows.every(r => r.length === sp.w), k);
    for (const r of sp.rows) for (const ch of r) assert.ok(ch === '.' || sp.pal[ch], `${k}: ${ch}`);
  }
});

test('the horrors\' look-ahead plays under an ordeal: its worlds draw the Frost afresh, and its moves are legal', () => {
  const run = K.fightRun(51, { floor: 3, kind: 'boss', boss: 'vigil' });
  Run.lockLineup(run); Run.beginFight(run);
  const g = run.fight.game, rp = Engine.makeRng(9);
  for (let i = 0; i < 6 && g.phase === 'battle'; i++) {
    if (g.turn === 'player') { Run.playerMove(run, K.REF.chooseMove(Engine.viewFor(g, 'player'), { rng: rp })); continue; }
    const legal = Engine.legalMoves(g, 'enemy');
    const ev = Run.enemyMove(run);
    assert.ok(ev && legal.some(m => m.pieceId === ev.pieceId && m.r === ev.to[0] && m.c === ev.to[1]));
  }
});
