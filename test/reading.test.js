const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../js/content');
const E = require('../js/engine');
const R = require('../js/run');
const AI = require('../js/ai');

function setup(ritebook = [], start = 'grandarmy', recruits = [], opponent = null) {
  const run = R.newRun({ seed: 72, start });
  run.ritebook = ritebook;
  for (const type of recruits) R.addUnit(run, type);
  R.enterNode(run, R.availableNodes(run)[0]);
  if (opponent) run.fight.host.army = opponent;
  assert.ok(R.lockLineup(run));
  return run;
}

test('every new map has a reachable Reading Room, with an alternate route', () => {
  for (let seed = 1; seed <= 140; seed++) {
    const run = R.newRun({ seed }), rows = run.map.rows;
    const rooms = R.allNodes(run).filter(n => n.kind === 'reading');
    assert.ok(rooms.length);
    for (const room of rooms) {
      assert.ok(room.row > 0 && room.row < rows.length - 1);
      assert.ok(rows[room.row - 1].some(n => n.links.includes(room.id)));
      assert.ok(rows[room.row].some(n => n.kind !== 'reading'));
      const i = rows[room.row].indexOf(room);
      assert.ok(![rows[room.row][i - 1], rows[room.row][i + 1]].some(n => n?.kind === 'shop'));
    }
  }
});

test('a lucid visit stocks three shelves and a tactic; a sale and general reroll use only sanity and leave the run dice alone', () => {
  const run = R.newRun({ seed: 28 }), { rngState, silver } = run;
  R.openReading(run);
  assert.equal(run.pending.shelves.length, 4);
  assert.equal(run.pending.types[3], 'tactic', 'the tactic shelf (docs/ENGINE_REWORK.md section 8)');
  const cost = R.readingPrice(run, 0);
  run.sanity = cost;
  assert.equal(R.buyReading(run, 0), null);
  run.sanity = cost + 1;
  assert.ok(R.buyReading(run, 0));
  assert.equal(run.sanity, 1);
  assert.equal(R.askReading(run), false);
  assert.equal(R.buyReading(run, 0), null);
  run.sanity = 3;
  const before = run.pending.shelves.slice();
  assert.ok(R.askReading(run));
  assert.equal(run.pending.shelves[0], before[0], 'the sold shelf stays sold');
  assert.notDeepEqual(run.pending.shelves.slice(1), before.slice(1));
  assert.equal(run.sanity, 1);
  assert.equal(run.rngState, rngState);
  assert.equal(run.silver, silver);
});

test('every expedition can pledge the first rite shelf on the same terms', () => {
  for (const start of Object.keys(C.STARTS)) {
    const run = R.newRun({ seed: 72, start });
    R.openReading(run);
    const before = run.sanity, rite = run.pending.shelves[0].id;
    const [witness] = R.witnessChoices(run, 0);
    assert.ok(witness, start);
    assert.ok(R.witnessChoices(run, 0).every(u => E.INFO[u.type].mover));
    assert.deepEqual(R.witnessChoices(run, 1), []);
    assert.equal(R.buyReading(run, 0, 'tome'), null);
    run.sanity = C.WITNESS_PAGE.stake;
    assert.equal(R.buyReading(run, 0, witness.uid), null);
    run.sanity = before;
    assert.ok(R.buyReading(run, 0, witness.uid));
    assert.deepEqual(run.witnesses, [witness.uid]);
    assert.ok(run.ritebook.includes(rite));
    assert.equal(run.sanity, before - C.WITNESS_PAGE.stake);
    assert.equal(R.buyReading(run, 0, witness.uid), null);
  }
});

test('an attack by the witness survives a save, with only standing witnesses repaid on a win', () => {
  const run = setup();
  R.beginFight(run);
  let g = run.fight.game;
  const witness = g.pieces.find(p => p.owner === 'player' && p.type === 'warlord');
  const other = g.pieces.find(p => p.owner === 'player' && p.type === 'runner');
  const volume = g.pieces.find(p => p.owner === 'enemy' && p.type === 'banner');
  g.pieces = g.pieces.filter(p => [witness, other, volume].includes(p) || (p.owner === 'player' && p.type === 'banner'));
  Object.assign(witness, { r: 1, c: 0 });
  Object.assign(volume, { r: 0, c: 0 });
  run.sanity = 15;
  run.witnesses = [witness.unit, witness.unit, other.unit];
  const event = R.playerMove(run, { pieceId: witness.id, r: 0, c: 0 });
  assert.ok(event.attack);
  assert.equal(g.winner, 'player');
  assert.equal(E.viewFor(g, 'enemy').witnesses, undefined);
  assert.equal(E.viewFor(g, 'enemy').witnessAttacks, undefined);
  const resumed = R.sanitize(JSON.parse(JSON.stringify(run)));
  g = resumed.fight.game;
  assert.ok(E.byId(g, witness.id).alive);
  assert.deepEqual(resumed.fight.witnessAttacks, [witness.unit]);
  assert.deepEqual(R.endFight(resumed).witness, { fulfilled: 2, forfeited: 1, refund: 12 });
  assert.deepEqual(resumed.witnesses, []);
});

test('a retreat forfeits a witness stake and old saves begin with no pledges', () => {
  const run = setup();
  R.beginFight(run);
  run.version = 11;
  delete run.witnesses;
  R.sanitize(run);
  assert.equal(run.version, R.VERSION);
  assert.deepEqual(run.witnesses, []);

  const g = run.fight.game, witness = g.pieces.find(p => p.owner === 'player' && p.unit !== 'tome');
  run.witnesses.push(witness.unit);
  run.fight.witnessAttacks = [witness.unit];
  run.relics.push('witch_bottle');
  g.phase = 'over'; g.winner = 'enemy';
  const summary = R.endFight(run);
  assert.equal(summary.secondChance, true);
  assert.deepEqual(summary.witness, { fulfilled: 0, forfeited: 1, refund: 0 });
  assert.deepEqual(run.witnesses, []);
});

test('Late Hour uses one copy and one reading and gives Lucid its discount', () => {
  const run = setup(['lateHour', 'lateHour', 'quietMind']);
  R.beginFight(run);
  const g = run.fight.game, sanity = run.sanity;
  g.tide = true;
  assert.ok(R.useAction(run, 'rite', { id: 'lateHour' }));
  assert.equal(g.memo.player.lateHour, true);
  assert.equal(run.sanity, sanity - 2);
  assert.deepEqual(run.ritebook, ['lateHour', 'quietMind']);
  assert.equal(R.useAction(run, 'rite', { id: 'quietMind' }), null);
  assert.equal(g.turn, 'player');
  assert.ok(!JSON.stringify(E.viewFor(g, 'enemy')).includes('ritebook'));
});

test('reading a rite leaves the last point of sanity', () => {
  const run = setup(['lateHour']);
  R.beginFight(run);
  run.fight.game.tide = true;
  run.sanity = C.RITES.lateHour.read;
  assert.equal(R.useAction(run, 'rite', { id: 'lateHour' }), null);
  assert.deepEqual(run.ritebook, ['lateHour']);
  run.sanity++;
  assert.ok(R.useAction(run, 'rite', { id: 'lateHour' }));
  assert.equal(run.sanity, 1);
});

test('Cleared Aisle preserves deployment, rerolls traps into the back row and records public facts', () => {
  const run = setup(['clearedAisle']);
  const g = run.fight.game, player = g.pieces.filter(p => p.owner === 'player');
  assert.ok(R.useAction(run, 'rite', { id: 'clearedAisle' }));
  assert.deepEqual(g.pieces.filter(p => p.owner === 'player'), player);
  const front = g.pieces.filter(p => p.owner === 'enemy' && p.r === E.frontRow(g, 'enemy'));
  assert.ok(front.length);
  assert.ok(front.every(p => p.type !== 'mine'));
  R.beginFight(run);
  assert.equal(g.uses.player.rite, 0);
  assert.ok(front.every(p => g.facts.player[p.id].includes('mine')));
});

test('Cleared Aisle replans from the horror view and public counts alone', () => {
  const run = setup(['clearedAisle']), g = run.fight.game;
  g.mods.player.kennel = [{ type: 'assassin', unit: 'hidden reserve', quirks: ['lidless'] }];
  g.mods.player.shaken = true;
  g.mods.player.broken = 2;
  const choose = AI.chooseHorrorSetup;
  let checked = false;
  AI.chooseHorrorSetup = (view, side, rng, opts) => {
    checked = true;
    assert.equal(side, 'enemy');
    assert.equal(opts.oppMods, view.mods.player);
    assert.equal(opts.oppMods.kennelCount, 1);
    for (const key of ['kennel', 'rite', 'shaken', 'broken']) assert.equal(opts.oppMods[key], undefined);
    assert.ok(view.pieces.filter(p => p.owner === 'player').every(p => p.type === null && p.unit === undefined));
    assert.equal(view.sanity, undefined);
    return choose(view, side, rng, opts);
  };
  try {
    assert.ok(R.useAction(run, 'rite', { id: 'clearedAisle' }));
    assert.ok(checked);
  } finally { AI.chooseHorrorSetup = choose; }
});

test('Misplaced Book trades the Volume unseen through the common relocation count', () => {
  const run = setup(['misplacedBook']);
  R.beginFight(run);
  const g = run.fight.game, t = R.riteTargets(run, 'misplacedBook')[0];
  assert.ok(t);
  const ev = R.useAction(run, 'rite', t);
  assert.ok(ev);
  assert.equal(E.byId(g, t.b).type, 'banner');
  assert.equal(E.byId(g, t.a).revealed, false);
  assert.equal(E.byId(g, t.b).revealed, false);
  assert.equal(g.volumeMoves.player, 1);
  assert.deepEqual(ev.fired.find(e => e.rule === 'misplacedBook').ids, []);
});

test('mutations have one effective copy, never enter the tutor pool, and can be cut at camp', () => {
  const run = R.newRun({ seed: 21 });
  const piece = run.army.find(u => E.INFO[u.type].mover);
  for (const [id, mutation] of Object.entries(C.MUTATIONS)) {
    assert.equal(mutation.stack.max, 1);
    assert.ok(!C.EARNABLE.includes(id));
  }
  piece.quirks.push('gills', 'manyJointed');
  const before = R.tollNow(run, piece.type, piece.quirks);
  assert.equal(before, R.tollNow(run, piece.type) + C.MUTATION.grief);
  run.screen = 'camp';
  assert.ok(R.cutMutation(run, piece.uid, 'gills'));
  assert.deepEqual(piece.quirks, ['manyJointed']);
  assert.equal(R.cutMutation(run, piece.uid, 'gills'), false);
});

test('Lidless rank stays hidden in setup and combat reports', () => {
  const run = setup([], 'grandarmy', ['runner']), g = run.fight.game;
  const [plain, lidless] = g.pieces.filter(p => p.owner === 'player' && p.type === 'runner');
  lidless.quirks.push('lidless', 'drowned');
  g.mods.player.drowned = true;
  g.mods.player.ord_oldHabits = true;
  g.oldSetup = [{ r: lidless.r, c: lidless.c, k: 'r2' }];
  const opening = {};
  E.startBattle(g, opening);
  assert.ok(!opening.fired.some(e => e.ids.includes(lidless.id)));

  g.mods.player.ord_familyLikeness = true;
  const volley = E.withEvent(g, {}, ev => { E.reveal(g, plain, 'fight'); return ev; });
  assert.ok(!volley.fired.some(e => e.ids.includes(lidless.id)));
  assert.ok(!volley.reveals.includes(lidless.id));
  g.mods.player.ord_candles = true;
  g.mods.enemy.turnedEye = 1;
  g.mods.enemy.eyesTurned = true;
  Object.assign(lidless, { r: 3, c: 2 }); Object.assign(plain, { r: 5, c: 0 });
  g.lakeGrid[3 * g.cols + 2] = 0;
  g.lakeGrid[4 * g.cols] = 0;
  g.eyes = [[3, 3]];
  g.memo.player.candles = [[3, 2]];
  const ev = E.applyMove(g, { pieceId: plain.id, r: 4, c: 0 });
  assert.ok(!ev.fired.some(e => e.ids.includes(lidless.id)));
  assert.equal(E.byId(E.viewFor(g, 'enemy'), lidless.id).type, null);
});

test('diagonal and water movement leave the mover’s printed rank possible', () => {
  const run = setup([], 'grandarmy', ['captain']);
  R.beginFight(run);
  const g = run.fight.game, p = g.pieces.find(p => p.owner === 'player' && p.type === 'captain');
  g.pieces = g.pieces.filter(q => q === p || q.type === 'banner' || q.owner === 'enemy');
  p.r = 4; p.c = 0; p.quirks.push('gills', 'manyJointed');
  g.lakeGrid[4 * g.cols + 1] = 1;
  assert.ok(E.movesFor(g,p).some(m => m.r === 4 && m.c === 1));
  const step = E.movesFor(g,p).find(m => m.diagonal);
  assert.ok(step);
  E.applyMove(g, step);
  const q = E.byId(E.viewFor(g, 'enemy'), p.id);
  assert.equal(q.moved, true);
  assert.equal(q.movedFar, false);
  assert.equal(q.type, null);
});

test('True Name wins against Grudge and a wrong name cannot draw back', () => {
  for (const [rank, expected] of [[7, 'attacker'], [6, 'defender']]) {
    const run = setup(['trueName'], 'grandarmy', ['seer'], { warlord: 1, banner: 1 });
    R.beginFight(run);
    const g = run.fight.game;
    const p = g.pieces.find(p => p.owner === 'player' && p.type === 'seer');
    const q = g.pieces.find(p => p.owner === 'enemy' && p.type === 'warlord');
    Object.assign(p, { r: 5, c: 0, revealed: false, withdraws: 1 });
    Object.assign(q, { r: 4, c: 0, revealed: false, quirks: ['grudge'] });
    g.lakeGrid[4 * g.cols] = 0;
    assert.ok(R.useAction(run, 'rite', { id: 'trueName', rank }));
    const ev = E.applyMove(g, { pieceId: p.id, r: q.r, c: q.c });
    assert.equal(ev.attack.result, expected);
    assert.ok(p.revealed && q.revealed);
    assert.equal(p.alive, expected === 'attacker');
    assert.equal(q.alive, expected === 'defender');
    assert.equal(g.memo.player.trueName, undefined);
  }
});

test('Exchanged Faces reveals its two targets publicly, excluding Lidless and the player Volume', () => {
  const run = setup(['exchangedFaces'], 'grandarmy', ['captain']);
  R.beginFight(run);
  const g = run.fight.game;
  const eligible = g.pieces.find(p => p.owner === 'player' && p.type === 'captain');
  for (const p of g.pieces) if (p.owner === 'player' && p !== eligible && p.type !== 'banner') {
    if (E.INFO[p.type].mover) p.quirks.push('lidless');
    else E.reveal(g, p, 'start');
  }
  const t = R.riteTargets(run, 'exchangedFaces')[0];
  assert.ok(t);
  const ev = R.useAction(run, 'rite', t);
  assert.ok(ev);
  assert.ok(ev.reveals.includes(eligible.id));
  assert.equal(E.byId(E.viewFor(g, 'enemy'), eligible.id).type, eligible.type);
  assert.equal(E.byId(E.viewFor(g, 'player'), t.piece).type, E.byId(g, t.piece).type);
  assert.ok(!g.pieces.find(p => p.owner === 'player' && p.type === 'banner').revealed);
});

test('Lidless keeps its rank hidden but its Eye immunity is public', () => {
  const run = setup([], 'grandarmy', ['captain']);
  const g = run.fight.game;
  const p = g.pieces.find(p => p.owner === 'player' && p.type === 'captain');
  p.quirks.push('lidless', 'marked');
  const front = E.frontRow(g, 'player');
  if (p.r !== front) assert.ok(E.swapInZone(g, 'player', { r: p.r, c: p.c }, { r: front, c: p.c }));
  g.eyes = [[front - 1, p.c]];
  R.beginFight(run);
  assert.equal(p.revealed, false);
  assert.equal(E.reveal(g, p, 'twist'), false);
  const q = E.byId(E.viewFor(g, 'enemy'), p.id);
  assert.equal(q.type, null);
  assert.deepEqual(q.quirks, ['lidless']);
});

function shelf(run, kind, id) {
  R.openReading(run);
  run.pending = { types: [kind], shelves: [{ kind, id }], sold: [], asked: [] };
}

test('lore costs the sanity ceiling and cannot cut it below twelve', () => {
  const run = R.newRun({ seed: 81 });
  shelf(run, 'lore', 'rollNames');
  run.maxSanity = 17;
  run.sanity = 17;
  assert.equal(R.buyReading(run, 0), C.LORE.rollNames.name);
  assert.equal(run.maxSanity, 12);
  assert.equal(run.sanity, 12);
  assert.equal(R.mindOf(run), 'steady');
  shelf(run, 'lore', 'rollNames');
  assert.equal(R.buyReading(run, 0), null);
  assert.equal(R.loreCount(run, 'rollNames'), 1);
});

test('Broken shops lead with a sale, keep one progression shelf, and a sold shelf cannot profit twice', () => {
  const run = R.newRun({ seed: 1 });
  run.sanity = 0;
  R.openReading(run);
  assert.equal(run.pending.shelves.length, 2);
  const card = run.pending.shelves[0], price = C.BARGAINS[card.id].price;
  assert.ok(price < 0);
  assert.ok(['rite', 'mutation', 'changed', 'lore', 'pact', 'bargain'].includes(run.pending.shelves[1].kind), 'a shelf to grow by');
  assert.ok(R.buyReading(run, 0));
  assert.equal(run.sanity, -price);
  assert.equal(R.buyReading(run, 0), null);
});

test('selling an hour adds a single pursuit to the master', () => {
  const run = R.newRun({ seed: 2 });
  shelf(run, 'bargain', 'sellHour');
  assert.ok(R.buyReading(run, 0));
  shelf(run, 'bargain', 'sellHour');
  assert.equal(R.buyReading(run, 0), null);
  R.setupFight(run, { kind: 'boss', id: '1-boss' });
  R.beginFight(run);
  assert.equal(run.fight.game.twists.filter(t => t.kind === 'pursuit').length, 1);
});
test('Buy its sleep suppresses the opening burst without changing when the master wakes', () => {
  const run = R.newRun({ seed: 3 });
  run.bosses[1] = 'curator';
  shelf(run, 'bargain', 'buySleep');
  assert.ok(R.buyReading(run, 0));
  R.setupFight(run, { kind: 'boss', id: '1-boss' });
  R.beginFight(run);
  const g = run.fight.game;
  assert.equal(g.wake.quiet, true);
  assert.equal(E.wakeLeft(g), E.halfArmy(g, 'enemy'));
});

test('Trade the ordeal redeals from its own deck only, and never deals a former ordeal back', () => {
  const run = R.newRun({ seed: 2 });
  const before = run.ordeals[1].id;
  shelf(run, 'bargain', 'tradeOrdeal');
  assert.ok(R.buyReading(run, 0));
  assert.notEqual(run.ordeals[1].id, before);
  assert.ok(C.BOSSES[R.bossOf(run, 1)].deck.includes(run.ordeals[1].id));
  shelf(run, 'bargain', 'tradeOrdeal');
  assert.equal(R.buyReading(run, 0), null);
});

test('pacts collect immediately, may be renounced at stairs, and block the Hungry Shelf’s silver loop', () => {
  const run = R.newRun({ seed: 3 });
  run.act = 2;
  shelf(run, 'pact', 'hungryShelf');
  const old = run.sanity;
  assert.ok(R.buyReading(run, 0));
  assert.equal(run.sanity, old - 4);
  R.openShop(run);
  assert.equal(R.servicePrice(run, 'rest'), Infinity);
  assert.equal(R.buy(run, 'rest'), null);
  run.pacts.push('longTable', 'borrowedHours');
  assert.equal(R.fieldCap(run), C.STARTS.grandarmy.cap + 1);
  run.screen = 'pact-stair';
  run.pending = { pacts: run.pacts.slice(), broken: [] };
  run.sanity = 6;
  R.breakPact(run, 0);
  assert.ok(R.settlePacts(run));
  assert.equal(run.sanity, 3);
  assert.deepEqual(run.pacts, ['longTable']);
  assert.equal(run.army.find(u => u.type === 'warlord').quirks.filter(q => q === 'marked').length, 2);
});

test('The Second Catalogue learns exactly whether the square behind the fallen horror holds a trap', () => {
  const run = setup();
  const g = run.fight.game;
  g.mods.player.secondCatalogue = 1;
  R.beginFight(run);
  const p = g.pieces.find(p => p.owner === 'player' && p.type === 'warlord');
  const q = g.pieces.find(p => p.owner === 'enemy' && p.type === 'runner');
  const trap = g.pieces.find(p => p.owner === 'enemy' && p !== q && p.type !== 'banner');
  for (const piece of g.pieces) if (piece !== q && piece !== trap && piece !== p && piece.r >= 3 && piece.r <= 5 && piece.c === 0) piece.c = 1;
  Object.assign(p, { r: 5, c: 0 });
  Object.assign(q, { r: 4, c: 0, revealed: false });
  Object.assign(trap, { r: 3, c: 0, type: 'mine', revealed: false });
  g.lakeGrid[4 * g.cols] = 0;
  const ev = E.applyMove(g, { pieceId: p.id, r: 4, c: 0 });
  assert.equal(ev.attack.result, 'attacker');
  assert.ok(!trap.revealed);
  assert.deepEqual(g.facts.player[trap.id], E.TYPES.filter(t => t !== 'mine'));
  assert.equal(g.facts.enemy[trap.id], undefined);
});

test('Sold faces fall due at the master, including a cash charge for a face it cannot collect', () => {
  const run = R.newRun({ seed: 2 });
  run.sanity = 15;
  shelf(run, 'bargain', 'sellFace');
  assert.ok(R.buyReading(run, 0));
  assert.equal(run.sanity, 25);
  R.setupFight(run, { kind: 'boss', id: '1-boss' });
  assert.ok(R.lockLineup(run));
  for (const p of run.fight.game.pieces.filter(p => p.owner === 'player' && p.type !== 'banner')) p.quirks.push('lidless');
  const ev = R.beginFight(run);
  assert.ok(ev.fired.some(e => e.rule === 'sellFace' && e.data.short === 1));
  assert.equal(ev.sanityLoss, run.fight.field + 10);
  assert.ok(run.fight.game.pieces.filter(p => p.owner === 'player' && p.type !== 'banner').every(p => !p.revealed));
});

test('Lucid Asylum stops a losing horror’s draw-back and never shares raw sanity', () => {
  const run = setup([], 'asylum');
  const g = run.fight.game;
  R.beginFight(run);
  assert.ok(g.mods.player.composure);
  const enemy = g.pieces.find(p => p.owner === 'enemy' && E.INFO[p.type].mover);
  const ours = g.pieces.find(p => p.owner === 'player' && E.INFO[p.type].rank >= 5);
  Object.assign(enemy, { r: 3, c: 0, type: 'seer', quirks: ['wary'], withdrawFrom: ['wary'], withdraws: 1 });
  Object.assign(ours, { r: 4, c: 0 });
  g.lakeGrid[4 * g.cols] = 0;
  g.turn = 'enemy';
  const view = E.viewFor(g, 'enemy');
  assert.ok(!('sanity' in view));
  assert.equal(E.drawsBack(view, E.byId(view, enemy.id), 'defender', E.byId(view, ours.id)), false);
  assert.equal(E.applyMove(g, { pieceId: enemy.id, r: 4, c: 0 }).attack.result, 'defender');
  assert.ok(!enemy.alive);
});

test('Admission costs sanity, uses the horror’s name and puts a relapse outside the host budget', () => {
  const run = R.newRun({ seed: 21, start: 'asylum' });
  run.screen = 'reward';
  run.result = { admissions: [{ id: 'e9', type: 'runner' }] };
  const old = run.sanity;
  assert.equal(R.admit(run, 'e9'), C.name('enemy', 'runner'));
  assert.equal(run.sanity, old - 8);
  assert.equal(R.admit(run, 'e9'), null);
  const admitted = run.army.at(-1);
  assert.equal(R.tollNow(run, admitted.type, admitted.quirks, admitted.admitted), C.SANITY.toll.runner);
  run.sanity = (run.maxSanity / 2) - 1;
  R.setupFight(run, { id: '1-0-0', kind: 'fight' });
  assert.deepEqual(run.fight.relapsed, ['runner']);
  assert.ok(!run.fight.lineup.includes(admitted.uid));
  assert.ok(R.benchAddWhy(run, admitted.uid));
  const host = R.hostFor(run);
  gCheck(run, host);
  function gCheck(run, host) {
    assert.ok(host.runner >= 1);
    assert.ok(R.lockLineup(run));
    const g = run.fight.game;
    const reserves = (g.mods.enemy.kennel || []).filter(p => p.type === 'runner').length;
    assert.equal((g.armies.enemy.runner || 0) + reserves, host.runner);
  }
});

test('Transference and Immersion each leave the night open and can be used once', () => {
  const asylum = R.newRun({ seed: 71, start: 'asylum' });
  asylum.screen = 'camp'; asylum.pending = {}; asylum.sanity = 21;
  const patient = asylum.army.find(u => C.STARTS.asylum.run.toll.free.includes(u.type));
  const mutation = R.nightChoices(asylum, patient.uid, 'transference')[0];
  assert.ok(R.campChange(asylum, patient.uid, 'transference', mutation));
  assert.ok(patient.quirks.includes(mutation));
  assert.equal(asylum.sanity, 29);
  assert.equal(asylum.screen, 'camp');
  assert.equal(R.campChange(asylum, patient.uid, 'transference', mutation), false);
  R.setupFight(asylum, { id: '1-0-0', kind: 'fight' });
  assert.ok(asylum.fight.lineup.includes(patient.uid));
  assert.equal(R.benchRemove(asylum, patient.uid), false);

  const order = R.newRun({ seed: 71, start: 'order' });
  order.screen = 'camp'; order.pending = {};
  const u = order.army.find(p => E.INFO[p.type].mover);
  const mark = R.nightChoices(order, u.uid, 'immersion')[0], before = order.sanity;
  assert.ok(R.campChange(order, u.uid, 'immersion', mark));
  assert.equal(order.sanity, before - C.IMMERSE);
  assert.ok(u.quirks.includes(mark));
  assert.equal(R.campChange(order, u.uid, 'immersion', mark), false);
});

test('the Tide-Book keeps two different readings, and each Unburnt Margin adds one reading', () => {
  const order = setup(['lateHour', 'quietMind', 'trueName'], 'order');
  R.beginFight(order);
  order.fight.game.tide = true;
  assert.ok(R.useAction(order, 'rite', { id: 'lateHour' }));
  assert.equal(R.useAction(order, 'rite', { id: 'lateHour' }), null);
  assert.ok(R.useAction(order, 'rite', { id: 'quietMind' }));
  assert.deepEqual(order.ritebook, ['lateHour', 'quietMind', 'trueName']);
  assert.deepEqual(R.riteTargets(order, 'trueName'), []);

  const run = R.newRun({ seed: 72 });
  run.ritebook = ['lateHour', 'quietMind', 'trueName'];
  run.relics.push('unburnt_margin', 'unburnt_margin');
  R.enterNode(run, R.availableNodes(run)[0]);
  R.beginFight(run);
  assert.equal(run.fight.game.uses.player.rite, 3);
  assert.ok(!('rite' in E.viewFor(run.fight.game, 'enemy').uses.player));
});

test('Haunts drain on room entry and sleep lifts every copy', () => {
  const run = R.newRun({ seed: 1 });
  run.screen = 'event'; run.pending = { id: 'catalogue', outcome: null };
  const old = run.sanity;
  assert.ok(R.eventChoose(run, 0));
  assert.equal(run.haunts, 1);
  assert.equal(run.sanity, old - 3);
  R.eventDone(run);
  run.haunts++;
  R.enterNode(run, R.availableNodes(run)[0]);
  assert.equal(run.sanity, old - 5);
  run.screen = 'camp'; run.pending = {};
  R.campRest(run);
  assert.equal(run.haunts, 0);
});

test('the Locked Ward recruits the named roles and Spring Tide sells a choice of two unheld rites', () => {
  const ward = R.newRun({ seed: 42, start: 'asylum' });
  ward.screen = 'event'; ward.pending = { id: 'lockedWard', outcome: null };
  assert.ok(R.eventChoose(ward, 0));
  const two = ward.army.slice(-2);
  assert.deepEqual(two.map(u => u.type), ['runner', 'assassin']);
  assert.ok(two.every(u => u.quirks.some(q => C.MUTATIONS[q])));
  const tide = R.newRun({ seed: 42, start: 'order' });
  tide.screen = 'event'; tide.pending = { id: 'springTide', outcome: null };
  const options = R.eventOptions(tide);
  assert.equal(options.length, 3);
  assert.notEqual(options[0].label, options[1].label);
  assert.ok(R.eventChoose(tide, 0));
  assert.equal(tide.ritebook.length, 1);
  assert.equal(C.RITES[tide.ritebook[0]].name, options[0].label);
  assert.equal(R.eventChoose(tide, 1), null);
});

test('Evensong pays only for a surviving piece raised through the Raise action', () => {
  const run = setup([], 'order');
  R.beginFight(run);
  const g = run.fight.game;
  const ours = g.pieces.filter(p => p.owner === 'player' && E.INFO[p.type].mover);
  for (const p of ours.slice(0, 2)) p.alive = false;
  ours[2].quirks.push('drowned');
  const raised = R.raise(run);
  assert.ok(raised);
  assert.equal(E.byId(g, raised.raised).raisedBy, 'raise');
  g.winner = 'player'; g.phase = 'over';
  assert.equal(R.endFight(run).evensong, C.EVENSONG);
});

function buyBargain(run, id) {
  if (C.BARGAINS[id].price < 0) run.sanity = Math.min(run.sanity, run.maxSanity + C.BARGAINS[id].price);
  const before = run.sanity;
  shelf(run, 'bargain', id);
  assert.equal(R.buyReading(run, 0), C.BARGAINS[id].name, id);
  assert.equal(run.sanity, before - C.BARGAINS[id].price);
}

test('the four reserve ideas are bargains with this floor’s master, and the Terror switches stay off', () => {
  for (const id of ['lightSleepers', 'knownFaces', 'dread', 'harsh']) assert.equal(C.TERROR_RESERVES[id].on, false);
  const plain = R.newRun({ seed: 4 });
  plain.bosses[1] = 'watchman';
  R.setupFight(plain, { kind: 'boss', id: '1-boss' });
  assert.equal(plain.fight.wake.when.kind, 'armyHalf');

  const light = R.newRun({ seed: 4 });
  light.bosses[1] = 'watchman';
  buyBargain(light, 'lightSleep');
  shelf(light, 'bargain', 'lightSleep');
  assert.equal(R.buyReading(light, 0), null);
  R.setupFight(light, { kind: 'boss', id: '1-boss' });
  assert.equal(light.fight.wake.when.kind, 'armyHalf');
  assert.equal(light.fight.wake.twists[0].every, 2);
  assert.match(R.masterRules(light, 1).join('\n'), /Let it sleep light/);

  const vigil = R.newRun({ seed: 4 });
  vigil.act = 3; vigil.bosses[3] = 'vigil';
  buyBargain(vigil, 'lightSleep');
  R.setupFight(vigil, { kind: 'boss', id: '3-boss' });
  assert.ok(R.lockLineup(vigil));
  R.beginFight(vigil);
  assert.equal(E.wakeLeft(vigil.fight.game), E.halfArmy(vigil.fight.game, 'enemy'));

  const climb = R.newRun({ seed: 4 });
  climb.act = 5; climb.bosses[5] = 'climber';
  climb.ordeals[5] = { id: 'ebb', second: null, boss: 'climber' };
  buyBargain(climb, 'lightSleep');
  R.setupFight(climb, { kind: 'boss', id: '5-boss' });
  assert.ok(climb.fight.twists.some(t => t.kind === 'climb'));

  const moth = R.newRun({ seed: 4 });
  moth.act = 5; moth.bosses[5] = 'mothmother';
  moth.ordeals[5] = { id: 'wetPowder', second: null, boss: 'mothmother' };
  shelf(moth, 'bargain', 'lightSleep');
  assert.equal(R.buyReading(moth, 0), null);

  const named = R.newRun({ seed: 4 });
  buyBargain(named, 'nameFaces');
  R.setupFight(named, { kind: 'boss', id: '1-boss' });
  assert.ok(R.lockLineup(named));
  const namedEv = R.beginFight(named);
  const learned = namedEv.fired.filter(e => e.rule === 'nameFaces' && e.ids && e.ids.length);
  assert.equal(learned.length, 2);
  for (const e of learned) {
    const p = E.byId(named.fight.game, e.ids[0]);
    assert.notEqual(p.type, 'banner');
    assert.equal(p.revealed, true);
  }
  const blind = R.newRun({ seed: 4 });
  buyBargain(blind, 'nameFaces');
  R.setupFight(blind, { kind: 'boss', id: '1-boss' });
  assert.ok(R.lockLineup(blind));
  for (const p of blind.fight.game.pieces.filter(p => p.owner === 'player' && p.type !== 'banner')) p.quirks.push('lidless');
  const blindEv = R.beginFight(blind);
  assert.ok(blindEv.fired.some(e => e.rule === 'nameFaces' && e.data.short === 2));
  assert.ok(blind.fight.game.pieces.filter(p => p.owner === 'player' && p.type !== 'banner').every(p => !p.revealed));

  const harsh = R.newRun({ seed: 4 });
  harsh.act = 2; harsh.bosses[2] = 'lodger';
  harsh.ordeals[2] = { id: 'movingDay', second: null, boss: 'lodger' };
  buyBargain(harsh, 'harshForm');
  shelf(harsh, 'bargain', 'harshForm');
  assert.equal(R.buyReading(harsh, 0), null);
  R.setupFight(harsh, { kind: 'boss', id: '2-boss' });
  const ordeal = harsh.fight.ordeals.find(o => o.id === 'movingDay');
  assert.equal(ordeal.params.n, C.ORDEALS.movingDay.harsh.n);

  const dread = R.newRun({ seed: 4 });
  buyBargain(dread, 'dreadToll');
  const bossCost = captainSight(dread, 'boss');
  const fight = R.newRun({ seed: 4 });
  buyBargain(fight, 'dreadToll');
  const ordinary = captainSight(fight, 'fight');
  assert.equal(bossCost, C.revealCost('captain', 1) + 1);
  assert.equal(ordinary, C.revealCost('captain', 1));
});

function captainSight(run, kind) {
  R.setupFight(run, { kind, id: kind === 'boss' ? '1-boss' : '1-fight' });
  assert.ok(R.lockLineup(run));
  R.beginFight(run);
  const g = run.fight.game;
  const ours = g.pieces.find(p => p.owner === 'player' && p.alive && E.INFO[p.type].mover);
  const foe = g.pieces.find(p => p.owner === 'enemy' && p.alive && E.INFO[p.type].mover);
  assert.ok(ours && foe, g.pieces.map(p => p.owner + ':' + p.type).join(' '));
  ours.type = 'warlord';
  foe.type = 'captain';
  const blocked = (r, c, keep) => !E.inBounds(g, r, c) || E.isLake(g, r, c) || g.pieces.some(p => p !== keep && p.alive && p.r === r && p.c === c);
  let placed = false;
  for (let r = 2; r <= 5 && !placed; r++) for (let c = 0; c < 8 && !placed; c++) {
    if (blocked(r, c, ours) || blocked(r - 1, c, foe)) continue;
    ours.r = r; ours.c = c; foe.r = r - 1; foe.c = c; placed = true;
  }
  assert.equal(placed, true);
  foe.revealed = false;
  const before = run.sanity;
  const ev = R.playerMove(run, { pieceId: ours.id, r: foe.r, c: foe.c });
  assert.equal(ev.attack.result, 'attacker');
  return before - run.sanity;
}
