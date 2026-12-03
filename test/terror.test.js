'use strict';
/* The Terrors (docs/TERRORS.md 14): five rules, one added at each Terror and kept by the ones below. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const C = require('../js/content.js');
const Run = require('../js/run.js');

const elites = map => map.rows.flat().filter(n => n.kind === 'elite');
const mapAt = (seed, act, terror) => {
  const run = Run.newRun({ seed, terror });
  run.act = act;
  run.rngState = run.rngState0;
  run.map = Run.generateMap(run);
  return run;
};

test('the five terrors, and the reserves and levers stay off', () => {
  assert.deepEqual(C.TERRORS.map(t => t.n), [1, 2, 3, 4, 5]);
  assert.equal(C.DEPTHS.length, 5);
  assert.equal(C.DEPTH_S, 0);
  for (const r of Object.values(C.TERROR_RESERVES)) assert.equal(r.on, false);
  for (const v of Object.values(C.HELD_LEVERS)) assert.equal(v, false);
  assert.deepEqual(C.FLOOR_ROWS, [3, 4, 4, 5, 5, 5]);
});

test('Crowded Halls adds one elite and never spends the opening row, a sole camp, shop or event, or the master', () => {
  for (let seed = 1; seed <= 240; seed++) for (let act = 1; act <= 6; act++) {
    const a = mapAt(seed, act, 0), b = mapAt(seed, act, 1);
    assert.equal(elites(b.map).length, elites(a.map).length + 1, `seed ${seed} floor ${act}`);
    assert.equal(b.map.rows.at(-1)[0].kind, 'boss');
    assert.equal(b.map.rows[0].some(n => n.kind === 'elite'), false);
    const only = kind => { const all = a.map.rows.flat().filter(n => n.kind === kind); return all.length === 1 ? all[0] : null; };
    for (const kind of ['camp', 'shop', 'event']) {
      const n = only(kind);
      if (!n) continue;
      const kept = b.map.rows.flat().find(x => x.id === n.id);
      assert.equal(kept && kept.kind, kind, `seed ${seed} floor ${act} ${kind}`);
    }
    const added = b.map.rows.flat().find(n => n.id.endsWith('-2-e'));
    if (added) {
      const linked = b.map.rows.flat().some(n => n.links.includes(added.id)) || added.links.length > 0;
      assert.equal(linked, true);
    }
  }
});

test('Lean Nights is paid as the descent sets out, and a loaded save keeps its sanity', () => {
  const fresh = Run.newRun({ seed: 3, terror: 0 });
  const lean = Run.newRun({ seed: 3, terror: 2 });
  assert.equal(lean.maxSanity, fresh.maxSanity - C.TERROR.sanity);
  assert.equal(lean.sanity, fresh.sanity - C.TERROR.sanity);
  assert.equal(Run.restAmount(lean), C.SANITY.rest - C.TERROR.rest);
  assert.equal(Run.innRestore(lean), C.INN.restore - C.TERROR.inn);
  assert.equal(Run.restAmount(fresh), C.SANITY.rest);
  const saved = JSON.parse(JSON.stringify(lean));
  saved.version = 12; saved.depth = 4; delete saved.terror;
  const back = Run.sanitize(saved);
  assert.equal(back.terror, 4);
  assert.equal(back.sanity, lean.sanity);
  assert.equal(back.depth, undefined);
  assert.equal(back.migratedTerror, true);
  const again = Run.sanitize(JSON.parse(JSON.stringify(back)));
  assert.equal(again.terror, 4);
  assert.equal(again.sanity, lean.sanity);
});

test('Sealed Ordeals hides the ordeal until the battle begins, and Terror 5 brings a second', () => {
  const openFight = terror => {
    const run = Run.newRun({ seed: 9, terror });
    run.pos = run.map.rows[2][0].id;
    Run.enterNode(run, run.map.rows[3][0].id);
    Run.lockLineup(run);
    return run;
  };
  const s = openFight(3);
  assert.equal(s.fight.ordeals.length, 1);
  assert.equal(s.fight.ordeals[0].sealed, true);
  assert.ok(s.fight.ordeals[0].deck.length >= 1);
  Run.beginFight(s);
  assert.equal(s.fight.ordeals[0].sealed, false);
  const two = openFight(5);
  assert.equal(two.fight.ordeals.length, 2);
  assert.equal(two.fight.ordeals.every(o => o.sealed), true);
  assert.notEqual(two.fight.ordeals[0].id, two.fight.ordeals[1].id);
  Run.beginFight(two);
  assert.equal(two.fight.ordeals.every(o => !o.sealed), true);
});

test('The Host Swells multiplies the budget and raises a Floor VI copy one step', () => {
  const plain = Run.newRun({ seed: 4, terror: 0 });
  const swelled = Run.newRun({ seed: 4, terror: 4 });
  const S = 40;
  for (const [k, act] of [['fight', 3], ['elite', 4], ['boss', 5]]) {
    const a = Run.budget(plain, k, act, S, 10);
    const b = Run.budget(swelled, k, act, S, 10);
    const parts = Run.budgetParts(swelled, k, act, S);
    const bare = Run.budgetParts(plain, k, act, S);
    assert.ok(parts.scaled >= Math.round(S * (C.SCALE_S[k][act - 1]) * C.TERROR.scale) - 1);
    assert.equal(parts.over, S + C.OVER_S[k][act - 1] + C.TERROR.over);
    assert.ok(b >= a);
    assert.ok(parts.scaled > bare.scaled || parts.over > bare.over);
  }
  const fielded = { warlord: 1, captain: 1, runner: 2, sapper: 1, mine: 1, banner: 1 };
  const before = Run.copyArmy('sleeper', fielded, 0, plain);
  const after = Run.copyArmy('sleeper', fielded, 0, swelled);
  const moved = [...new Set(Object.keys(before).concat(Object.keys(after)))].filter(t => (before[t] || 0) !== (after[t] || 0));
  assert.equal(moved.length, 2);
  const from = moved.find(t => (after[t] || 0) < (before[t] || 0));
  const to = moved.find(t => (after[t] || 0) > (before[t] || 0));
  const step = ['martyr', 'runner', 'seer', 'assassin'].includes(from) ? 'sapper' : C.PROMOTE[from];
  assert.equal(to, step);
  assert.equal((before[from] || 0) - (after[from] || 0), 1);
});

test('a bot may set one terror or a reserve; a player save cannot', () => {
  const only = Run.newRun({ seed: 1, terror: 5, bot: true, terrorSet: [1] });
  assert.equal(Run.hasTerror(only, 1), true);
  assert.equal(Run.hasTerror(only, 2), false);
  assert.equal(only.maxSanity, Run.newRun({ seed: 1 }).maxSanity);
  const player = Run.newRun({ seed: 1, terror: 0, terrorSet: [4] });
  assert.equal(player.terrorSet, undefined);
  assert.equal(Run.hasTerror(player, 4), false);
  const saved = Run.sanitize(JSON.parse(JSON.stringify(only)));
  assert.equal(saved.terrorSet, undefined);
  assert.equal(Run.hasTerror(saved, 2), true, 'without the set, the terror number applies');
});

test('a win opens the next terror for that expedition only', () => {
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
    const mv = require('../js/engine.js').legalMoves(run.fight.game, 'player')[0];
    if (mv) Run.playerMove(run, mv);
  }
});

test('the set-out sheet, the tips and How to play name the terrors', () => {
  const ui = fs.readFileSync('js/ui.js', 'utf8');
  assert.match(ui, /terrorOpen:/);
  assert.match(ui, /terrorRun:/);
  assert.match(ui, /Going deeper/);
  assert.match(ui, /data-act="terror-pick"/);
  assert.doesNotMatch(ui, /'depth-up'/);
  assert.doesNotMatch(ui, /'depth-down'/);
  assert.doesNotMatch(ui, /expedition-depth/);
});
