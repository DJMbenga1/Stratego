'use strict';
/* The Terrors (docs/TERRORS.md 15): five rules, one added at each Terror and kept by the ones below: The Press, The
 * Tithe, They Remember, The Unquiet Host, The Vault Keeps Both. The first five (Crowded Halls, Lean Nights, Sealed
 * Ordeals, The Host Swells, Two Ordeals) are reserves since 8 Dec 2026, kept with the fixes of docs/UNLOCKS_AUDIT.md. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const C = require('../js/content.js');
const Run = require('../js/run.js');
const Engine = require('../js/engine.js');
const K = require('./ai-kit.js');
const { INFO } = Engine;

const elites = map => map.rows.flat().filter(n => n.kind === 'elite');
const mapAt = (seed, act, reserves) => {
  const run = Run.newRun({ seed, bot: true, reserves: reserves || [] });
  run.act = act;
  run.rngState = run.rngState0;
  run.map = Run.generateMap(run);
  return run;
};
// A fight of a kind on a floor at a Terror: the first room made that kind (a master: the floor's last room).
function fightAt(terror, opts) {
  opts = opts || {};
  const run = Run.newRun({ seed: opts.seed || 8, terror, start: opts.start || 'grandarmy' });
  run.act = opts.floor || 1; run.newFloor = false;
  if (opts.floor > 1) { run.map = Run.generateMap(run); }
  for (const t of opts.extra || ['major', 'colonel', 'sapper', 'runner']) Run.addUnit(run, t);
  const kind = opts.kind || 'fight';
  if (kind === 'boss') { run.pos = run.map.rows[run.map.rows.length - 2][0].id; Run.enterNode(run, run.map.rows[run.map.rows.length - 1][0].id); }
  else { run.map.rows[0][0].kind = kind; Run.enterNode(run, run.map.rows[0][0].id); }
  return run;
}

test('the five terrors, and the reserves and levers stay off', () => {
  assert.deepEqual(C.TERRORS.map(t => t.n), [1, 2, 3, 4, 5]);
  assert.deepEqual(C.TERRORS.map(t => t.id), ['press', 'tithe', 'remember', 'unquiet', 'both']);
  assert.equal(C.DEPTHS.length, 5);
  assert.equal(C.DEPTH_S, 0);
  for (const id of ['crowded', 'lean', 'sealed', 'swell', 'two', 'lightSleepers', 'knownFaces', 'dread', 'harsh']) assert.equal(C.TERROR_RESERVES[id].on, false, id);
  for (const v of Object.values(C.HELD_LEVERS)) assert.equal(v, false);
  assert.deepEqual(C.FLOOR_ROWS, [3, 4, 4, 5, 5, 5]);
  // The texts are the numbers (docs/UNLOCKS_AUDIT.md T14).
  assert.match(C.TERROR_RESERVES.lean.line, new RegExp(`the inn restores ${C.INN.restore - C.TERROR.inn}\\.`));
  assert.match(C.TERRORS[1].line, new RegExp(`${C.TERROR.tithe.sanity} sanity, ${C.TERROR.tithe.silver} silver`));
});

/* ---------- Terror 1: The Press ---------- */
test('The Press: the strongest horror fights with Relentless in every fight, an elite\'s two strongest', () => {
  const strongest = (g, n) => g.pieces.filter(p => p.owner === 'enemy' && p.type !== 'banner' && INFO[p.type].mover)
    .sort((a, b) => INFO[b.type].rank - INFO[a.type].rank || (a.id < b.id ? -1 : 1)).slice(0, n);
  const plain = fightAt(0); K.begin(plain);
  assert.ok(!plain.fight.game.pieces.some(p => p.owner === 'enemy' && (p.quirks || []).includes('relentless')), 'no Terror: an ordinary fight has none');
  const one = fightAt(1); K.begin(one);
  const g = one.fight.game;
  assert.ok(strongest(g, 1)[0].quirks.includes('relentless'));
  assert.equal(g.mods.enemy.xf_relentless, 1);
  const elite = fightAt(1, { kind: 'elite' }); K.begin(elite);
  for (const p of strongest(elite.fight.game, 2)) assert.ok(p.quirks.includes('relentless'), p.type);
  // Never on your side.
  assert.ok(!g.pieces.some(p => p.owner === 'player' && (p.quirks || []).includes('relentless') && !one.army.some(u => u.uid === p.unit && u.quirks.includes('relentless'))));
});

/* ---------- Terror 2: The Tithe ---------- */
test('The Tithe: the stair asks a relic, sanity, silver or a soldier, and a soldier sits out the floor below', () => {
  const run = Run.newRun({ seed: 5, terror: 2 });
  for (const t of ['major', 'colonel', 'sapper']) Run.addUnit(run, t);
  run.silver = 100;
  run.pending = { boss: true, options: [] }; run.screen = 'reward';
  Run.chooseReward(run, null);
  assert.equal(run.act, 2);
  assert.equal(run.screen, 'tithe');
  const kinds = Run.titheOptions(run).map(o => o.kind);
  assert.deepEqual(kinds, ['relic', 'sanity', 'silver', 'soldier']);
  assert.ok(Run.titheWhy(run, 'relic', 'no_such_relic'));
  const u = run.army.find(x => x.type === 'colonel');
  assert.match(Run.payTithe(run, 'soldier', u.uid), /sits out/);
  assert.equal(run.screen, 'map');
  assert.ok(Run.sitsOut(run, u));
  // It cannot be fielded on this floor, and is back on the next.
  const node = run.map.rows[0][0]; node.kind = 'fight';
  Run.enterNode(run, node.id);
  assert.ok(!run.fight.lineup.includes(u.uid));
  assert.ok(Run.benchAddWhy(run, u.uid));
  run.act = 3;
  assert.ok(!Run.sitsOut(run, u));
  // The other prices.
  for (const [kind, sub, check] of [['silver', undefined, (r, b) => r.silver === b.silver - C.TERROR.tithe.silver], ['sanity', undefined, (r, b) => r.sanity === b.sanity - C.TERROR.tithe.sanity],
    ['relic', 'pallid_mask', r => !r.relics.includes('pallid_mask')]]) {
    const r = Run.newRun({ seed: 5, terror: 2 }); r.silver = 100;
    r.pending = { boss: true, options: [] }; r.screen = 'reward';
    Run.chooseReward(r, null);
    const before = { sanity: r.sanity, silver: r.silver };
    assert.ok(Run.payTithe(r, kind, sub), kind);
    assert.ok(check(r, before), kind);
  }
  // No Terror 2, no tithe.
  const free = Run.newRun({ seed: 5, terror: 1 });
  free.pending = { boss: true, options: [] }; free.screen = 'reward';
  Run.chooseReward(free, null);
  assert.equal(free.screen, 'map');
});

/* ---------- Terror 3: They Remember ---------- */
test('They Remember: Old Habits stands in every elite and master fight, a master\'s with the longer memory', () => {
  const elite = fightAt(3, { kind: 'elite' });
  const o = elite.fight.ordeals.find(x => x.id === 'oldHabits');
  assert.ok(o && o.terror);
  assert.deepEqual(o.params, { fights: C.TERROR.remember.elite });
  const plain = fightAt(3);
  assert.ok(!(plain.fight.ordeals || []).some(x => x.id === 'oldHabits'), 'an ordinary fight forgets');
  const below = fightAt(2, { kind: 'elite' });
  assert.ok(!(below.fight.ordeals || []).some(x => x.id === 'oldHabits'));
  const master = Run.newRun({ seed: 8, terror: 3 });
  const plan = Run.masterPlan(master, 2);
  const m = plan.ordeals.find(x => x.id === 'oldHabits');
  assert.deepEqual(m.params, { fights: C.TERROR.remember.boss });
  // An Old Habits the master brings already takes the longer memory, and it eases no host.
  const both = Run.rememberOrdeal([{ id: 'oldHabits', params: { fights: 1 } }], 'boss');
  assert.equal(both.length, 1);
  assert.equal(both[0].params.fights, 3);
  assert.equal(Run.ordealEase([{ id: 'oldHabits', terror: true }]), 0);
  // The elite's setup marks: a piece set where its rank stood last fight starts face up.
  K.begin(elite);
  const g = elite.fight.game;
  assert.ok(g.mods.player.ord_oldHabits);
});

/* ---------- Terror 4: The Unquiet Host ---------- */
test('The Unquiet Host: the first horror to fall rises again face down on their back row, known for what it was', () => {
  const s = K.position([{ type: 'colonel', r: 3, c: 0 }, { type: 'colonel', r: 3, c: 2 }, { type: 'banner', r: 5, c: 5 }],
    [{ type: 'major', r: 2, c: 0, shown: true }, { type: 'runner', r: 2, c: 2, shown: true }, { type: 'banner', r: 0, c: 5 }], { mods: { enemy: { terror_unquiet: 1 } } });
  s.turn = 'player';
  const major = Engine.pieceAt(s, 2, 0);
  Engine.applyMove(s, { pieceId: Engine.pieceAt(s, 3, 0).id, r: 2, c: 0 });
  assert.equal(major.alive, true, 'it rose');
  assert.equal(major.revealed, false);
  assert.equal(major.r, Engine.backRow(s, 'enemy'));
  const view = Engine.viewFor(s, 'player');
  assert.deepEqual(Engine.TYPES.filter(t => !(view.facts && view.facts[major.id] || s.facts.player[major.id] || []).includes(t)), ['major'], 'your notes keep what it was');
  assert.equal(s.memo.enemy.unquiet.n, 1);
  // The second to fall stays down.
  s.turn = 'player';
  const runner = Engine.pieceAt(s, 2, 2);
  Engine.applyMove(s, { pieceId: Engine.pieceAt(s, 3, 2).id, r: 2, c: 2 });
  assert.equal(runner.alive, false);
  // From Floor IV two rise.
  assert.deepEqual(C.TERROR.unquiet, [1, 1, 1, 2, 2, 2]);
  const run = fightAt(4); K.begin(run);
  assert.equal(run.fight.game.mods.enemy.terror_unquiet, 1);
  const none = fightAt(3); K.begin(none);
  assert.equal(none.fight.game.mods.enemy.terror_unquiet, undefined);
});

/* ---------- Terror 5: The Vault Keeps Both ---------- */
test('The Vault Keeps Both: Floor VI\'s second master wakes as the first falls, those who fell sit out, harsh ordeals', () => {
  const run = Run.newRun({ seed: 3, terror: 5 });
  run.act = 6; run.newFloor = false; run.map = Run.generateMap(run);
  for (const t of ['major', 'colonel', 'sapper', 'runner']) Run.addUnit(run, t);
  const first = run.bosses[6], other = C.BOSS_POOL[6].find(id => id !== first);
  // Both masters' ordeals take their harsh forms.
  const o = Run.ordealsFor(run, 6)[0];
  if (C.ORDEALS[o.id].harsh) assert.deepEqual(o.params, Object.assign({}, C.ORDEALS[o.id].harsh, o.id === 'brand' ? o.params : {}));
  run.pos = run.map.rows[run.map.rows.length - 2][0].id;
  run.lastFell = [run.army[1].uid];
  run.pending = { boss: true, options: [] }; run.screen = 'reward';
  Run.chooseReward(run, null);
  assert.equal(run.over, null, 'not over yet');
  assert.equal(run.screen, 'fight');
  assert.equal(run.fight.boss, other);
  assert.deepEqual(run.vault, { first, second: other, fallen: [run.army[1].uid] });
  assert.ok(!run.fight.lineup.includes(run.army[1].uid), 'who fell to the first sits out');
  assert.ok(Run.sitsOut(run, run.army[1]));
  // The second's spoils end the descent.
  run.fight = null; run.pending = { boss: true, options: [] }; run.screen = 'reward';
  Run.chooseReward(run, null);
  assert.ok(run.over && run.over.won);
  // Below Terror 5 the first master's fall ends it.
  const four = Run.newRun({ seed: 3, terror: 4 });
  four.act = 6; four.pending = { boss: true, options: [] }; four.screen = 'reward';
  Run.chooseReward(four, null);
  assert.ok(four.over && four.over.won);
});

/* ---------- The reserves (the first five Terrors) and the fixes ---------- */
test('Crowded Halls adds one elite and never spends the opening row, a sole camp, shop or event, a Reading Room, the Quartermaster, a dig site or the master', () => {
  for (let seed = 1; seed <= 160; seed++) for (let act = 1; act <= 6; act++) {
    const a = mapAt(seed, act), b = mapAt(seed, act, ['crowded']);
    assert.equal(elites(b.map).length, elites(a.map).length + 1, `seed ${seed} floor ${act}`);
    assert.equal(b.map.rows.at(-1)[0].kind, 'boss');
    assert.equal(b.map.rows[0].some(n => n.kind === 'elite'), false);
    const only = kind => { const all = a.map.rows.flat().filter(n => n.kind === kind); return all.length === 1 ? all[0] : null; };
    for (const kind of ['camp', 'shop', 'event', 'reading', 'quartermaster']) {
      const n = only(kind);
      if (!n) continue;
      const kept = b.map.rows.flat().find(x => x.id === n.id);
      assert.equal(kept && kept.kind, kind, `seed ${seed} floor ${act} ${kind}`);
    }
    const added = b.map.rows.flat().find(n => n.id.endsWith('-2-e'));
    if (added) {
      assert.ok(b.map.rows.flat().some(n => n.links.includes(added.id)), 'reached');
      assert.ok(added.links.length > 0, 'leads on');
    }
  }
  // Set before Floor I's map is drawn (docs/UNLOCKS_AUDIT.md T2).
  const one = Run.newRun({ seed: 7, bot: true, reserves: ['crowded'] }), none = Run.newRun({ seed: 7 });
  assert.equal(elites(one.map).length, elites(none.map).length + 1);
});

test('Lean Nights is paid as the descent sets out, and a loaded save keeps its sanity', () => {
  const fresh = Run.newRun({ seed: 3, terror: 0 });
  const lean = Run.newRun({ seed: 3, bot: true, reserves: ['lean'] });
  assert.equal(lean.maxSanity, fresh.maxSanity - C.TERROR.sanity);
  assert.equal(lean.sanity, fresh.sanity - C.TERROR.sanity);
  assert.equal(Run.restAmount(lean), C.SANITY.rest - C.TERROR.rest);
  assert.equal(Run.innRestore(lean), C.INN.restore - C.TERROR.inn);
  assert.equal(Run.restAmount(fresh), C.SANITY.rest);
  const old = Run.newRun({ seed: 3, terror: 2 });
  const saved = JSON.parse(JSON.stringify(old));
  saved.version = 12; saved.depth = 4; delete saved.terror;
  const back = Run.sanitize(saved);
  assert.equal(back.terror, 4);
  assert.equal(back.sanity, old.sanity);
  assert.equal(back.depth, undefined);
  assert.equal(back.migratedTerror, true);
  const again = Run.sanitize(JSON.parse(JSON.stringify(back)));
  assert.equal(again.terror, 4);
  assert.equal(again.sanity, old.sanity);
});

test('Sealed Ordeals hides the ordeal until the battle begins, and Two Ordeals brings a second', () => {
  const openFight = reserves => {
    const run = Run.newRun({ seed: 9, bot: true, reserves });
    run.pos = run.map.rows[2][0].id;
    Run.enterNode(run, run.map.rows[3][0].id);
    Run.lockLineup(run);
    return run;
  };
  const s = openFight(['sealed']);
  assert.equal(s.fight.ordeals.length, 1);
  assert.equal(s.fight.ordeals[0].sealed, true);
  assert.ok(s.fight.ordeals[0].deck.length >= 1);
  Run.beginFight(s);
  assert.equal(s.fight.ordeals[0].sealed, false);
  const two = openFight(['sealed', 'two']);
  assert.equal(two.fight.ordeals.length, 2);
  assert.equal(two.fight.ordeals.every(o => o.sealed), true);
  assert.notEqual(two.fight.ordeals[0].id, two.fight.ordeals[1].id);
  Run.beginFight(two);
  assert.equal(two.fight.ordeals.every(o => !o.sealed), true);
});

test('a sealed ordeal gives nothing away: the column is eased alike, Turncoats hide, the second\'s list never names the first, met ordeals drop', () => {
  // The column's ease is the least the deck may bring (T3).
  const deck = ['outOfPlace', 'wearyFeet'];
  const least = Math.min(...deck.map(id => C.ORDEALS[id].ease || 0));
  for (const id of deck) assert.equal(Run.ordealEase([{ id, sealed: true, deck }]), least);
  // Turncoats out of the shown column while sealed.
  const run = Run.newRun({ seed: 4, bot: true, reserves: ['sealed'] });
  run.act = 5; run.newFloor = false; run.map = Run.generateMap(run);
  for (const t of ['major', 'colonel', 'captain', 'sapper', 'runner', 'seer', 'major', 'colonel', 'captain', 'warlord', 'sapper', 'runner']) Run.addUnit(run, t);
  run.bosses[5] = 'climber'; run.ordeals[5] = { id: 'turncoats', second: null, boss: 'climber' };
  run.pos = run.map.rows[run.map.rows.length - 2][0].id;
  Run.enterNode(run, run.map.rows[run.map.rows.length - 1][0].id);
  assert.ok(run.fight.ordeals[0].sealed);
  const shown = Run.hostFor(run, run.fight.lineup, true), real = Run.hostFor(run, run.fight.lineup);
  const size = a => Object.values(a).reduce((n, k) => n + k, 0);
  assert.ok(Run.turncoatsNow(run, run.fight.lineup).length > 0);
  assert.notDeepEqual(shown, real, 'the real host holds the turned');
  assert.ok(size(shown) <= size(real));
  assert.ok(!Run.masterRules(run, 5).some(l => /^Would turn now/.test(l)));
  // The second's list is the same whichever first is dealt (T4), and holds the true second.
  for (let seed = 1; seed <= 60; seed++) {
    const r = Run.newRun({ seed, bot: true, reserves: ['sealed', 'two'] });
    for (const act of [1, 2, 3, 4, 5, 6]) {
      const d = r.ordeals[act];
      if (!d.id || !d.second) continue;
      const lists = [];
      for (const f of C.BOSSES[r.bosses[act]].deck.filter(id => C.ORDEALS[id].built && id !== d.second)) {
        const copy = JSON.parse(JSON.stringify(r)); copy.ordeals[act] = Object.assign({}, d, { id: f });
        const o = Run.ordealsFor(copy, act);
        if (o[1]) lists.push(o[1].deck.slice().sort().join());
      }
      assert.ok(lists.every(l => l === lists[0]), `${seed} ${act}`);
      const o = Run.ordealsFor(r, act);
      assert.ok(o[1].deck.includes(d.second));
      // An ordeal met on an earlier floor is never named again (T16).
      const met = Object.keys(r.ordeals).filter(a => +a < act).flatMap(a => [r.ordeals[a].id, r.ordeals[a].second]).filter(Boolean);
      assert.ok(o[0].deck.every(id => id === d.id || !met.includes(id)), `${seed} ${act} first`);
    }
  }
  // A sealed list of one names it (T17).
  assert.match(C.ordealLines([{ id: 'frost', sealed: true, deck: ['frost'] }])[0], /can only be The Frost/);
});

test('The Host Swells strengthens a preset and raises a Floor VI copy one rank along the promotions, never the assassin', () => {
  const plain = Run.newRun({ seed: 4, terror: 0 });
  const swelled = Run.newRun({ seed: 4, bot: true, reserves: ['swell'] });
  const enc = C.ENCOUNTERS.find(e => e.act === 1);
  const preset = swell => C.enemyArmy(1, 'fight', enc, () => 0, Run.capacity(1), swell);
  assert.equal(preset(true).major, (preset(false).major || 0) + 1);
  for (const fielded of [{ warlord: 1, captain: 1, runner: 2, sapper: 1, mine: 1, banner: 1 }, { assassin: 2, runner: 3, mine: 2, banner: 1 }, { warlord: 1, assassin: 1, seer: 1, banner: 1 }]) {
    const before = Run.copyArmy('sleeper', fielded, 0, plain);
    const after = Run.copyArmy('sleeper', fielded, 0, swelled);
    assert.equal(after.assassin || 0, before.assassin || 0, 'the assassin stays');
    const moved = [...new Set(Object.keys(before).concat(Object.keys(after)))].filter(t => (before[t] || 0) !== (after[t] || 0));
    if (!moved.length) continue;
    assert.equal(moved.length, 2);
    const from = moved.find(t => (after[t] || 0) < (before[t] || 0)), to = moved.find(t => (after[t] || 0) > (before[t] || 0));
    assert.equal(to, C.PROMOTE[from]);
    assert.equal(INFO[to].rank, INFO[from].rank + 1);
  }
});

test('a bot may set one terror or a reserve; a player save cannot', () => {
  const only = Run.newRun({ seed: 1, terror: 5, bot: true, terrorSet: [1] });
  assert.equal(Run.hasTerror(only, 1), true);
  assert.equal(Run.hasTerror(only, 2), false);
  const player = Run.newRun({ seed: 1, terror: 0, terrorSet: [4], reserves: ['lean'] });
  assert.equal(player.terrorSet, undefined);
  assert.equal(player.reserves, undefined);
  assert.equal(Run.hasTerror(player, 4), false);
  const saved = Run.sanitize(JSON.parse(JSON.stringify(only)));
  assert.equal(saved.terrorSet, undefined);
  assert.equal(Run.hasTerror(saved, 2), true, 'without the set, the terror number applies');
});

test('a win opens the next terror for that expedition only, and the end card names one only when it opened', () => {
  const meta = { wins: 0, unlocked: {}, terrors: { dig: { won: 0, pick: 0, carried: 0 } } };
  const won = Run.metaAfterEnd(meta, { startId: 'dig', terror: 2, won: true, act: 6 });
  assert.equal(won.terrors.dig.won, 2);
  assert.equal(Run.terrorOpen(won, 'dig'), 3);
  assert.equal(Run.terrorOpen(won, 'kennel'), 0);
  assert.equal(meta.terrors.dig.won, 0, 'the meta passed in is not written');
  const lost = Run.metaAfterEnd(won, { startId: 'dig', terror: 3, won: false, act: 2 });
  assert.equal(lost.terrors.dig.won, 2);
  const top = Run.metaAfterEnd(won, { startId: 'dig', terror: 5, won: true, act: 6 });
  assert.equal(top.terrors.dig.won, 5);
  assert.equal(Run.terrorOpen(top, 'dig'), 5);
  const lib = Run.metaAfterEnd({ wins: 0, unlocked: {} }, { startId: 'library', terror: 1, won: true, act: 6 });
  assert.equal(lib.terrors.grandarmy.won, 1);
  assert.equal(lib.wins, 1);
  assert.equal(lib.unlocked.win, true);
  // The end card (T1): a win at Terror 2 opens 3; a win below the best opens nothing; Terror 5 says every Terror.
  const dig = Run.newRun({ seed: 1, start: 'dig', terror: 2 });
  assert.match(Run.terrorEndLine(meta, won, dig, true), /^Terror 3 opens for the/);
  const low = Run.newRun({ seed: 1, start: 'dig', terror: 1 });
  assert.equal(Run.terrorEndLine(won, Run.metaAfterEnd(won, { startId: 'dig', terror: 1, won: true, act: 6 }), low, true), '');
  assert.equal(Run.terrorEndLine(won, lost, Run.newRun({ seed: 1, start: 'dig', terror: 3 }), false), '');
  assert.match(Run.terrorEndLine(won, top, Run.newRun({ seed: 1, start: 'dig', terror: 5 }), true), /every Terror/);
});

test('an old depth carries over as open terrors, and a later expedition reads the same carry', () => {
  const meta = { v: 0, depth: 3, depthPick: 2, wins: 1, bestAct: 6, unlocked: { win: true } };
  const carried = Math.min(5, meta.depth || 0);
  meta.carriedAll = carried;
  meta.terrors = { dig: { won: -1, pick: Math.min(meta.depthPick, carried), carried } };
  delete meta.depth; delete meta.depthPick; meta.v = 2;
  assert.equal(Run.terrorOpen(meta, 'dig'), 3);
  assert.equal(Run.terrorRow(meta, 'dig').pick, 2);
  assert.equal(Run.terrorRow(meta, 'dig').won, -1);
  assert.equal(Run.terrorOpen(meta, 'works'), 3);
  const none = { v: 2, carriedAll: 0, terrors: {} };
  assert.equal(Run.terrorOpen(none, 'dig'), 0);
});

test('every expedition sets up a fight at Terror 5, with its doctrine on the board', () => {
  for (const id of Object.keys(C.STARTS)) {
    const run = Run.newRun({ seed: 8, start: id, terror: 5 });
    const node = run.map.rows[0][0];
    node.kind = 'fight';
    Run.enterNode(run, node.id);
    Run.lockLineup(run);
    Run.beginFight(run);
    const mods = run.fight.game.mods.player;
    const want = C.STARTS[run.startId].mods;
    assert.ok(Object.keys(want).some(k => mods[k]), id);
    const mv = Engine.legalMoves(run.fight.game, 'player')[0];
    if (mv) Run.playerMove(run, mv);
  }
});

test('the set-out sheet and How to play name the terrors', () => {
  const ui = fs.readFileSync('js/ui.js', 'utf8');
  // How to play names the Terrors in one line (the basic rules, owner 9 Dec 2026); each one's rule is on the wheel.
  assert.match(ui, /Win a descent to open the next <b>Terror<\/b> for that expedition/);
  assert.match(ui, /data-act="terror-pick"/);
  assert.match(ui, /renderTithe/);
  assert.doesNotMatch(ui, /'depth-up'/);
  assert.doesNotMatch(ui, /'depth-down'/);
  assert.doesNotMatch(ui, /expedition-depth/);
});
