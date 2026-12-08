'use strict';
/* The occult overhaul's Milestone 6 (docs/OCCULT_OVERHAUL.md section 8): the occult systems together. The horrors'
 * hosts never read your occult investment; the expeditions' own integrations (the Dig's occult finds); every kept
 * action of a rite, a mind or a pact named in the grant registry; and the statistics of a descent. No flag. */
const test = require('node:test');
const assert = require('node:assert/strict');
const Engine = require('../js/engine.js');
const C = require('../js/content.js');
const Run = require('../js/run.js');
const { INFO } = Engine;

// An army deep in the occult: a mutation on every mover, rites, lore, pacts (the Long Table twice) and the occult relics.
function occult(run) {
  for (const u of run.army) if (INFO[u.type].mover) {
    const id = Object.keys(C.MUTATIONS).find(m => C.mutationFits(m, u.type, run.startId, u.quirks));
    if (id) u.quirks.push(id);
  }
  run.ritebook = ['lateHour', 'emptyGrave', 'unholyMuster'];
  run.pacts = ['longTable', 'longTable', 'hollowThrone', 'debtOfBlood', 'borrowedRegiment', 'borrowedHourglass', 'circleBelow'];
  run.lore = { clearFlame: 1, openVein: 1, hollowScripture: 1 };
  run.relics.push('black_anatomy', 'perfect_specimen', 'broken_seal', 'ordered_mind', 'dark_assembly', 'twin_glass');
}
// The horrors of a fight as it begins: their host, their mods and where they stand.
function horrors(seed, start, kind, act, mod) {
  const run = Run.newRun({ seed, start });
  run.act = act; run.newFloor = false;
  if (mod) mod(run);
  if (kind === 'boss') { run.pos = run.map.rows[2][0].id; Run.enterNode(run, run.map.rows[3][0].id); }
  else { run.map.rows[0][0].kind = kind; Run.enterNode(run, run.map.rows[0][0].id); }
  const host = JSON.stringify(Run.hostFor(run));
  Run.lockLineup(run); Run.beginFight(run);
  const g = run.fight.game;
  return { host, mods: JSON.stringify(g.mods.enemy),
    stand: g.pieces.filter(p => p.owner === 'enemy').map(p => `${p.type}@${p.r},${p.c}:${(p.quirks || []).join('+')}`).sort().join(' ') };
}

test('mutations, rites, lore, pacts, the Long Table and an action engine never strengthen the horrors (matched seeds)', () => {
  let n = 0;
  for (const start of Object.keys(C.STARTS)) for (const kind of ['fight', 'elite', 'boss']) for (const act of [1, 3]) {
    const plain = horrors(3, start, kind, act), deep = horrors(3, start, kind, act, occult);
    assert.deepEqual(deep, plain, `${start} ${kind} Floor ${act}`);
    n++;
  }
  assert.ok(n >= 48);
});

test('the Dig’s occult finds: one find in four also holds a rite or a mutation draft, beside its relic; none after the last master', () => {
  // A won fight with finds dug, on many seeds: the relics as ever, and about a quarter of the finds an occult draft.
  let finds = 0, occultFinds = 0, relics = 0;
  for (let seed = 1; seed <= 30; seed++) {
    const run = Run.newRun({ seed, start: 'dig' });
    run.newFloor = false;
    run.map.rows[0][0].kind = 'fight'; Run.enterNode(run, run.map.rows[0][0].id);
    Run.lockLineup(run); Run.beginFight(run);
    run.fight.dug = 2;
    const held = run.relics.length, g = run.fight.game;
    g.phase = 'over'; g.winner = 'player'; g.reason = 'banner';
    const sum = Run.endFight(run);
    finds += 2;
    relics += run.relics.length - held;
    const got = (run.boons || []).filter(b => b.src === 'digFind');
    assert.equal(got.length, sum.dugOccult || 0);
    for (const b of got) {
      assert.ok(b.kind === 'rite' || b.kind === 'notes');
      assert.equal(b.draft.length, 3);
      assert.ok(b.draft.every(id => (b.kind === 'rite' ? C.RITES : C.MUTATIONS)[id]));
    }
    occultFinds += got.length;
  }
  assert.ok(relics >= finds, 'every find still keeps its relic');
  assert.ok(occultFinds >= 4 && occultFinds <= 28, 'about one in four: ' + occultFinds + ' of ' + finds);
  // The last master: nothing waits (the descent is over).
  const run = Run.newRun({ seed: 2, start: 'dig' });
  run.act = C.ACTS.length;
  assert.equal(Run.digOccult(run, { seed: 1, dug: 0 }), 0);
  // A Dig find's mutation is an acquisition (the Anatomist's Notes count it); the Notes' own never is.
  assert.ok(C.DIG_FIND && C.DIG_FIND.name && C.DIG_FIND.icon);
});

test('every kept action of a rite, a mind or a pact is in the grant registry, with its kind and who may take it', () => {
  for (const src of ['borrowedStep', 'stolenSecond', 'borrowedEye', 'teethBeneath', 'namelessPursuit', 'hourWithoutEnd', 'procession', 'unfinishedGesture',
    'trueName', 'clearedAisle', 'misplacedBook', 'exchangedFaces', 'lateHour', 'openVein', 'geometryTeeth', 'orderedMind', 'clearFlame', 'circleBelow', 'whisperingDark']) {
    const G = Engine.GRANT_SOURCES[src];
    assert.ok(G, src + ' is registered');
    assert.ok(Engine.GRANT_TYPES[G.type] && G.what && G.origin, src + ' says its kind, its origin and who acts');
    assert.ok(C.RULE_NAMES[src], src + ' is named');
  }
});

test('the occult’s statistics: only what the run counts exactly, nothing at zero', () => {
  const run = Run.newRun({ seed: 7, start: 'grandarmy' });
  assert.deepEqual(Run.occultStats(run), [], 'a fresh army shows nothing');
  const u = run.army.find(x => x.type === 'major');
  u.quirks.push('gills');
  run.pacts = ['hollowThrone', 'debtOfBlood'];
  run.ritebook = ['lateHour'];
  const rows = Object.fromEntries(Run.occultStats(run));
  assert.equal(rows['Soldiers with a mutation'], 1);
  assert.equal(rows['Mutations held'], '1 (1 different)');
  assert.equal(rows['Rites held'], 1);
  assert.equal(rows['Pacts kept'], '2 (9 sanity at each stair)');
  assert.ok(!('Rites read' in rows));
});

test('a kept action of the occult drawn in a fight is counted for the descent; one of a plain relic is not', () => {
  const run = Run.newRun({ seed: 7, start: 'grandarmy' });
  run.newFloor = false;
  run.map.rows[0][0].kind = 'fight'; Run.enterNode(run, run.map.rows[0][0].id);
  Run.lockLineup(run); Run.beginFight(run);
  const g = run.fight.game;
  if (g.turn !== 'player') Run.enemyMove(run);
  const p = g.pieces.find(q => q.owner === 'player' && q.alive && INFO[q.type].mover && Engine.movesFor(g, q).some(m => !m.attack));
  g.memo.player.bank = [{ src: 'openVein', type: 'move', noAttack: true, by: p.id }, { src: 'peoplesArmy', type: 'step', free: true, by: p.id }];
  const t = Engine.ACTIONS.drawBanked.targets(Engine.viewFor(g, 'player'), 'player').find(x => x.src === 'openVein');
  assert.ok(t, 'the Open Vein’s move is offered');
  assert.ok(Run.useAction(run, 'drawBanked', t));
  assert.equal(run.stats.occultDraws, 1);
});

test('The Binding keeps a mutation once, keeps its exclusions, and a lent one stays lent', () => {
  const run = Run.newRun({ seed: 5, start: 'order' });
  run.screen = 'camp'; run.pending = {};
  const [k, v] = [Run.addUnit(run, 'captain'), Run.addUnit(run, 'captain')];
  k.quirks = ['secondHeart']; v.quirks = ['secondHeart', 'stoneBones', 'theDeathless'];
  v.lent = ['theDeathless'];
  assert.ok(Run.bind(run, k.uid, v.uid));
  const u = run.army.find(x => x.uid === k.uid);
  assert.equal(u.quirks.filter(q => q === 'secondHeart').length, 1, 'a mutation is one copy');
  assert.ok(u.quirks.includes('stoneBones') && u.quirks.includes('theDeathless'));
  assert.deepEqual(u.lent, ['theDeathless'], 'the lent mutation stays lent');
  // The floor's end takes it back from the piece that kept it.
  run.boons = [];
  Run.covenantEnds(run);
  assert.ok(!u.quirks.includes('theDeathless') && u.quirks.includes('stoneBones'));
  // Every mutation it holds fits it, with none it excludes.
  for (const q of u.quirks.filter(x => C.MUTATIONS[x])) assert.ok(C.mutationFits(q, u.type, run.startId, u.quirks.filter(x => x !== q)), q);
});

test('two still pieces never ask each other: a resting engine and a resting Stone Bones', () => {
  const s = Engine.createGame('skirmish');
  const mk = (id, owner, type, r, c, extra) => Object.assign({ id, owner, type, r, c, alive: true, revealed: true, seen: 'fight', mask: null, moved: false, movedFar: false,
    far: 0, steps: 0, lastFrom: null, quirks: [], moveOnce: 0, kills: 0, unit: owner === 'player' ? 'u' + id : null }, extra || {});
  // The Barnacled rest as an engine does (on an even turn); Stone Bones rests the turn after it attacked.
  s.pieces = [mk('p0', 'player', 'major', 4, 2, { quirks: ['stoneBones'], boneTurn: 1 }), mk('p1', 'player', 'runner', 5, 0, { quirks: ['barnacled'] }),
    mk('e0', 'enemy', 'colonel', 0, 2), mk('e1', 'enemy', 'warlord', 0, 5)];
  s.phase = 'battle'; s.turn = 'player'; s.turnCount = 2; s.moves = { player: 1, enemy: 1 };
  Engine.fillUses(s);
  const [a, b] = ['p0', 'p1'].map(id => Engine.byId(s, id));
  assert.doesNotThrow(() => { Engine.movesFor(s, a); Engine.movesFor(s, b); });
  // Nothing else of theirs could move, so both rests lapse.
  assert.ok(Engine.movesFor(s, a).length > 0 && Engine.movesFor(s, b).length > 0);
  // With a third piece free to move, both rest.
  s.pieces.push(mk('p2', 'player', 'sapper', 5, 6));
  assert.equal(Engine.movesFor(s, a).length, 0);
  assert.equal(Engine.movesFor(s, b).length, 0);
});
