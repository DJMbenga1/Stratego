'use strict';
/* The bug hunt over the accessions and the new Terrors (8 Dec 2026): each fix with the case that found it. */
const test = require('node:test');
const assert = require('node:assert');
const Engine = require('../js/engine.js');
const C = require('../js/content.js');
const Run = require('../js/run.js');
const { INFO } = Engine;

function piece(id, owner, type, r, c) {
  return { id, owner, type, r, c, alive: true, revealed: false, mask: null, moved: false, movedFar: false,
    lastFrom: null, quirks: [], moveOnce: 0, kills: 0, unit: null, withdraws: 0, withdrawFrom: [] };
}
function board(player, enemy, mods = {}) {
  const P = Engine.PRESETS.skirmish;
  const s = Engine.createGame(Object.assign({}, P, { armies: { player: P.army, enemy: P.army }, combat: {} }));
  s.pieces = [];
  let i = 0;
  for (const [type, r, c, x] of player) s.pieces.push(Object.assign(piece('p' + i++, 'player', type, r, c), x || {}));
  i = 0;
  for (const [type, r, c, x] of enemy) s.pieces.push(Object.assign(piece('e' + i++, 'enemy', type, r, c), x || {}));
  for (const side of ['player', 'enemy']) { s.armies[side] = {}; for (const p of s.pieces) if (p.owner === side) s.armies[side][p.type] = (s.armies[side][p.type] || 0) + 1; }
  Object.assign(s.mods.player, mods.player || {}); Object.assign(s.mods.enemy, mods.enemy || {});
  s.phase = 'battle'; s.turn = 'player'; Engine.fillUses(s);
  return s;
}

test('the Floor-Plan\'s and the Garrison Diary\'s boons survive a save, and the Floor-Plan\'s lapses at its stair', () => {
  const run = Run.newRun({ seed: 5, start: 'grandarmy', unlocks: 'all' });
  run.relics.push('annotated_floorplan');
  run.pending = { boss: true };
  Run.afterReward(run);
  assert.deepEqual(Run.boonsOf(run).map(b => b.kind), ['plan']);
  assert.deepEqual(Run.boonsOf(Run.sanitize(JSON.parse(JSON.stringify(run)))).map(b => b.kind), ['plan']);
  const lesson = Run.sanitize(JSON.parse(JSON.stringify(Object.assign({}, run, { boons: [{ kind: 'lesson', src: 'garrison_diary', uid: run.army[0].uid, draft: ['steady'] }] }))));
  assert.deepEqual(lesson.boons.map(b => b.kind), ['lesson']);
  // Down the next stair, the room of the floor above is no longer there to change.
  const floor = run.boons[0].floor;
  run.act = floor + 1;
  Run.covenantEnds(run);
  assert.deepEqual(run.boons, []);
});

test('the Unpicker\'s Needle reads the face the horrors see: a disguise counts, on the state as on their view', () => {
  const s = board([['captain', 3, 0, { mask: 'major' }], ['banner', 5, 5]],
    [['major', 2, 0, { moved: true }], ['sapper', 1, 3], ['runner', 0, 5], ['banner', 0, 0]], { enemy: { needleGate: 2 } });
  s.turn = 'enemy';
  const v = Engine.viewFor(s, 'enemy');
  assert.equal(Engine.needled(s, 'enemy'), Engine.needled(v, 'enemy'));
  const key = m => JSON.stringify(m);
  assert.deepEqual(Engine.legalMoves(s, 'enemy').map(key).sort(), Engine.legalMoves(v, 'enemy').map(key).sort());
  // One copy: a soldier wearing a trap's face is what it gates.
  const t = board([['captain', 3, 0, { mask: 'mine' }], ['banner', 5, 5]],
    [['major', 2, 0, { moved: true }], ['banner', 0, 0]], { enemy: { needleGate: 1 } });
  assert.equal(Engine.needled(t, 'enemy'), true);
  assert.equal(Engine.needled(Engine.viewFor(t, 'enemy'), 'enemy'), true);
});

test('the Thinned Veil: a soldier that steps out under a face that cannot move shows the lie', () => {
  const run = Run.newRun({ seed: 7, start: 'grandarmy', unlocks: 'all' });
  run.newFloor = false; run.ritebook = ['thinnedVeil']; run.sanity = 30; run.relics.push('pallid_mask');
  const node = Run.availableNodes(run).map(id => Run.nodeById(run, id))[0];
  node.kind = 'fight';
  Run.enterNode(run, node.id); Run.lockLineup(run);
  const g = run.fight.game, front = Engine.frontRow(g, 'player'), mid = (g.cols - 1) / 2;
  assert.ok(Run.riteTargets(run, 'thinnedVeil').length, 'the Veil may be read at placement');
  const p = g.pieces.filter(q => q.owner === 'player' && q.r === front && INFO[q.type].mover && !INFO[q.type].far && !Engine.pieceAt(g, Engine.forwardRow(g, 'player'), q.c))
    .sort((a, b) => Math.abs(a.c - mid) - Math.abs(b.c - mid) || a.c - b.c)[0];
  assert.ok(Engine.setMask(g, p.id, 'mine'));
  Run.useAction(run, 'rite', { id: 'thinnedVeil' });
  Run.beginFight(run);
  assert.equal(p.moved, true);
  assert.equal(p.mask, null, 'a trap does not step out');
  const seen = Engine.viewFor(g, 'enemy').pieces.find(x => x.id === p.id);
  assert.ok(!(seen.revealed && seen.type === 'mine'), 'the horrors never see a trap that moved');
});

test('the Spent Dream read again: the next horror falls one fall sooner, never two at once', () => {
  const s = board(
    ['captain', 'sapper', 'sapper', 'runner', 'runner', 'runner', 'runner', 'runner', 'runner', 'major'].map((t, i) => [t, 4 + Math.floor(i / 6), i % 6]).concat([['banner', 5, 5]]),
    [0, 1, 2, 3, 4].map(c => ['colonel', 1, c, { revealed: true }]).concat([['banner', 0, 5]]), { player: { rite: 5 } });
  const fall = id => { const p = Engine.byId(s, id); p.alive = false; s.falls.player[p.type] = (s.falls.player[p.type] || 0) + 1; };
  const alive = () => s.pieces.filter(p => p.owner === 'enemy' && p.alive && p.type !== 'banner').length;
  Engine.useAction(s, 'player', 'rite', { id: 'spentDream' });
  for (let i = 1; i <= 8; i++) { fall('p' + i); Engine.fire(s, 'turnEnd', { side: 'player' }); }
  assert.equal(alive(), 3, 'two fell at falls 3 and 6');
  Engine.useAction(s, 'player', 'rite', { id: 'spentDream' });
  for (let k = 0; k < 3; k++) Engine.fire(s, 'turnEnd', { side: k % 2 ? 'player' : 'enemy' });
  assert.equal(alive(), 2, 'the next was owed at fall 9; one sooner is fall 8, which has come: one more');
  fall('p9'); Engine.fire(s, 'turnEnd', { side: 'player' });
  assert.equal(alive(), 2, 'every second fall from there');
});

test('the Vault Keeps Both (Terror 5): the first master of the Vault fallen, the second takes the field from the fight\'s end', () => {
  const vaultRun = () => {
    const run = Run.newRun({ seed: 3, terror: 5, start: 'grandarmy', unlocks: 'all' });
    run.act = 6; run.newFloor = false; run.map = Run.generateMap(run);
    for (const t of ['major', 'colonel', 'sapper', 'runner']) Run.addUnit(run, t);
    run.pos = run.map.rows[run.map.rows.length - 2][0].id;
    Run.enterNode(run, run.map.rows[run.map.rows.length - 1][0].id);
    Run.lockLineup(run); Run.beginFight(run);
    return run;
  };
  const win = run => {
    const g = run.fight.game;
    for (const p of g.pieces) if (p.owner === 'enemy' && p.type !== 'banner') p.alive = false;
    g.phase = 'over'; g.winner = 'player'; g.reason = 'movers';
    return Run.endFight(run);
  };
  const run = vaultRun(), first = run.fight.boss;
  const s = win(run);
  assert.notEqual(run.screen, 'over', 'the descent goes on');
  assert.ok(run.vault && run.vault.first === first && run.vault.second !== first);
  assert.equal(s.vault, run.vault.second);
  assert.ok(run.fight && run.fight.boss === run.vault.second, 'the second master\'s fight is set');
  // The second fallen: the descent is won.
  Run.lockLineup(run); Run.beginFight(run);
  win(run);
  assert.equal(run.screen, 'over');
  assert.equal(run.over.won, true);
  // Below Terror 5 the first master of the Vault wins the descent.
  const plain = Run.newRun({ seed: 3, terror: 4, start: 'grandarmy', unlocks: 'all' });
  plain.act = 6; plain.newFloor = false; plain.map = Run.generateMap(plain);
  plain.pos = plain.map.rows[plain.map.rows.length - 2][0].id;
  Run.enterNode(plain, plain.map.rows[plain.map.rows.length - 1][0].id);
  Run.lockLineup(plain); Run.beginFight(plain);
  win(plain);
  assert.equal(plain.screen, 'over');
  // Every mover fell to the first: none sits out the second (no locked lineup).
  const all = vaultRun();
  all.fight.fellUnits = all.army.filter(u => INFO[u.type].mover).map(u => u.uid);
  win(all);
  assert.deepEqual(all.vault.fallen, []);
  assert.equal(Run.lockLineup(all), true);
});

test('the Unquiet Host (Terror 4): a horror rises only where their back row has room, and only what rose is told', () => {
  const run = Run.newRun({ seed: 11, terror: 4, start: 'grandarmy', unlocks: 'all' });
  run.act = 6; run.newFloor = false; run.map = Run.generateMap(run);
  for (const t of ['major', 'colonel', 'sapper', 'runner', 'seer', 'captain']) Run.addUnit(run, t);
  run.map.rows[0][0].kind = 'fight'; Run.enterNode(run, run.map.rows[0][0].id);
  Run.lockLineup(run); Run.beginFight(run);
  const g = run.fight.game;
  const stray = g.pieces.find(p => p.owner === 'enemy' && p.alive && p.r === 2);
  if (stray) { stray.r = 1; stray.c = 4; }
  const w = g.pieces.find(p => p.owner === 'player' && p.alive && p.type === 'warlord');
  w.r = 2; w.c = 0;
  const target = Engine.pieceAt(g, 1, 0);
  const ev = Engine.applyMove(g, Engine.legalMoves(g, 'player').find(m => m.pieceId === w.id && m.r === 1 && m.c === 0));
  assert.equal(Engine.byId(g, target.id).alive, false);
  assert.ok(!(ev.fired || []).some(e => e.rule === 'unquiet'), 'no room: nothing is told');
  assert.deepEqual(g.memo.enemy.unquiet, { n: 0, wait: [target.id] }, 'it waits, its rising unspent');
  // Room on their back row: it rises there after the next move.
  const back = Engine.backRow(g, 'enemy'), gone = g.pieces.find(p => p.owner === 'enemy' && p.alive && p.r === back && p.type !== 'banner');
  gone.alive = false; gone.r = -1;
  const mv = Engine.legalMoves(g, g.turn)[0];
  const ev2 = Engine.applyMove(g, mv);
  const risen = (ev2.fired || []).find(e => e.rule === 'unquiet');
  assert.ok(risen && risen.ids.includes(target.id));
  const p = Engine.byId(g, target.id);
  assert.ok(p.alive && p.r === back, 'on their back row, as printed');
  assert.equal(g.memo.enemy.unquiet.n, 1);
});

test('Turncoats never turns a soldier who sits out (the Tithe\'s), and the harsh-form bargain closes where ordeals are harsh already', () => {
  const run = Run.newRun({ seed: 3, terror: 2, start: 'grandarmy', unlocks: 'all' });
  run.act = 5; run.newFloor = false; run.map = Run.generateMap(run);
  run.bosses[5] = 'climber'; run.ordeals = run.ordeals || {}; run.ordeals[5] = { id: 'turncoats', second: null, boss: 'climber' };
  for (const t of ['major', 'colonel', 'sapper', 'runner', 'seer', 'captain', 'runner', 'runner', 'sapper', 'major', 'colonel', 'captain']) Run.addUnit(run, t);
  const w = run.army.find(u => u.type === 'warlord'); w.sitsOut = 5;
  run.pos = run.map.rows[run.map.rows.length - 2][0].id;
  Run.enterNode(run, run.map.rows[run.map.rows.length - 1][0].id);
  const tc = Run.turncoatsNow(run, run.fight.lineup);
  assert.equal(tc.length, 3);
  assert.ok(!tc.includes(w), 'the benched soldier is not on the floor to be turned');
  // Take the harsh form: open below Terror 5, closed on the Vault's floor at Terror 5.
  const r4 = Run.newRun({ seed: 3, terror: 4, start: 'grandarmy', unlocks: 'all' }); r4.act = 6;
  const r5 = Run.newRun({ seed: 3, terror: 5, start: 'grandarmy', unlocks: 'all' }); r5.act = 6;
  assert.equal(Run.bargainAvailable(r4, 'harshForm'), true);
  assert.equal(Run.bargainAvailable(r5, 'harshForm'), false);
  r5.act = 5;
  assert.equal(Run.bargainAvailable(r5, 'harshForm'), true, 'above the Vault it may still be taken');
});

const flagsAll = () => { const f = {}; for (const id of Engine.standardFlags()) f['xf_' + id] = 1; return f; };
const go = (s, id, r, c) => Engine.applyMove(s, { pieceId: id, r, c });

test('the Hand of Glory: a face it will not let you show is paid as one short, and an unpaid disguise comes off', () => {
  const s = board([['major', 5, 0], ['runner', 5, 1], ['sapper', 5, 2], ['banner', 5, 5]], [['runner', 0, 0], ['banner', 0, 5]],
    { player: { handOfGlory: 1, nameFaces: 1, sellFace: 1 } });
  s.phase = 'deploy';
  const sev = { fired: [], reveals: [], notes: [] };
  Engine.startBattle(s, sev);
  const shortOf = rule => sev.fired.filter(e => e.rule === rule).reduce((n, e) => n + ((e.data && e.data.short) || 0), 0);
  assert.deepEqual(sev.reveals, []);
  assert.equal(shortOf('sellFace'), 1);
  assert.equal(shortOf('nameFaces'), 2);
  const m = board([['major', 5, 0, { mask: 'colonel' }], ['runner', 5, 1], ['sapper', 5, 2], ['captain', 4, 0], ['banner', 5, 5]], [['runner', 0, 0], ['colonel', 0, 1], ['banner', 0, 5]],
    { player: { handOfGlory: 1, maskDebt: 1, masks: 0 } });
  m.armies.player.colonel = 1; m.phase = 'deploy';
  assert.equal(Engine.masksOwed(m, 'player'), 1);
  Engine.startBattle(m, { fired: [], reveals: [], notes: [] });
  assert.equal(Engine.byId(m, 'p0').mask, null, 'the disguise it could not pay for');
  assert.ok(!m.pieces.some(p => p.owner === 'player' && p.revealed));
});

test('the Restorer\'s Thread: the Hymn\'s vessel is no fall and is never raised', () => {
  const s = board([['major', 4, 2], ['colonel', 4, 3, { quirks: ['stalwart'] }], ['runner', 5, 0, { alive: false }], ['runner', 5, 1, { alive: false }], ['sapper', 5, 2], ['banner', 5, 5]],
    [['runner', 0, 0], ['banner', 0, 5]], { player: Object.assign({ hymn: true, restorersThread: 1 }, flagsAll()), enemy: flagsAll() });
  s.memo.player.thread = { falls: 2, used: 0 };
  const t = Engine.ACTIONS.hymn.targets(Engine.viewFor(s, 'player'), 'player').find(x => x.by === 'p0' && x.at === 'p1');
  const ev = Engine.useAction(s, 'player', 'hymn', t);
  assert.ok(!ev.fired.some(e => e.rule === 'restorersThread'));
  assert.equal(Engine.byId(s, 'p1').alive, false);
  assert.equal(s.memo.player.thread ? s.memo.player.thread.falls : 2, 2);
});

test('the Shelf-Mark: no note is left on the Volume alone, and a kept action follows its soldier', () => {
  const s = board([['major', 5, 0], ['runner', 5, 1], ['sapper', 5, 2], ['mine', 5, 3], ['banner', 5, 4]],
    [['runner', 0, 0], ['banner', 0, 5]], { player: { shelfMark: 1 } });
  Engine.learn(s, 'enemy', 'p0', ['mine'], 'test');
  Engine.learn(s, 'enemy', 'p4', ['mine'], 'test');
  Engine.useAction(s, 'player', 'shelfMark', null);
  assert.deepEqual(Object.keys(Engine.viewFor(s, 'enemy').facts).filter(id => id[0] === 'p'), []);
  for (let seed = 1; seed <= 12; seed++) {
    const t = board([['mine', 5, 0, { lidlessSeen: true, quirks: ['lidless'] }], ['major', 5, 1], ['sapper', 5, 2], ['runner', 5, 3], ['banner', 5, 5]],
      [['runner', 0, 0], ['banner', 0, 5]], { player: { shelfMark: 1 } });
    for (let i = 0; i < seed; i++) Engine.nextRand(t);
    t.memo.player.bank = [{ src: 'advanceLine', type: 'step', by: 'p0', free: true }];
    Engine.useAction(t, 'player', 'shelfMark', null);
    assert.equal(Engine.byId(t, t.memo.player.bank[0].by).type, 'mine', 'the trap keeps its own step');
    const shown = Engine.viewFor(t, 'enemy').pieces.filter(p => p.owner === 'player' && (p.quirks || []).includes('lidless'));
    assert.deepEqual(shown, [], 'no Lidless mark left on a square it no longer holds');
  }
});

test('the Marshal Below: a Command for a kill of yours, never for a horror that fell on its own turn', () => {
  const s = board([['captain', 4, 2], ['sapper', 5, 0], ['runner', 5, 1], ['banner', 5, 5]],
    [['runner', 3, 2], ['major', 0, 0], ['banner', 0, 5]], { player: Object.assign({ marshalBelow: 1 }, flagsAll()), enemy: flagsAll() });
  s.turn = 'enemy';
  go(s, 'e0', 4, 2);
  assert.equal(Engine.byId(s, 'e0').alive, false);
  s.turn = 'player'; s.movedThisTurn = { player: [], enemy: [] }; s.extra.player = null;
  const b = go(s, 'p1', 4, 0);
  assert.ok(!b.fired.some(e => e.rule === 'marshalBelow'));
  assert.ok(!(s.extra.player && s.extra.player.src === 'marshalBelow'));
  // Its copies all come at the first kill, as its line says.
  assert.equal(C.PACTS.marshalBelow.stack.line(2), 'The Marshal Below x2: your first kill in each fight keeps two Commands, with 6 sanity upkeep.');
});

test('the Book of Exchanges: a soldier shown by the clash it falls in keeps no swap, and the book keeps the use', () => {
  const s = board([['captain', 4, 2], ['runner', 4, 3], ['sapper', 5, 0], ['banner', 5, 5]], [['warlord', 3, 2], ['banner', 0, 5]],
    { player: Object.assign({ bookExchanges: 1 }, flagsAll()), enemy: flagsAll() });
  go(s, 'p0', 3, 2);
  assert.equal(Engine.byId(s, 'p0').alive, false);
  assert.equal(s.memo.player.exchanges || 0, 0);
  assert.deepEqual(s.memo.player.bank || [], []);
  Engine.withEvent(s, {}, () => Engine.reveal(s, Engine.byId(s, 'p1'), 'rule'));
  assert.deepEqual((s.memo.player.bank || []).map(x => [x.src, x.by]), [['bookExchanges', 'p1']]);
});

// A descent's first fight, entered as the map deals it (the variants' tests).
function firstFight(start, variant) {
  const run = Run.newRun({ seed: 5, start, variant, unlocks: 'all' });
  run.newFloor = false;
  const node = Run.availableNodes(run).map(id => Run.nodeById(run, id)).find(n => n.kind === 'fight') || Run.nodeById(run, Run.availableNodes(run)[0]);
  node.kind = 'fight';
  Run.enterNode(run, node.id); Run.lockLineup(run); Run.beginFight(run);
  return run;
}

test('Bedlam: a soldier shown from the start wears no face, and a hidden one still does', () => {
  const s = board([['major', 4, 0, { quirks: ['glassSkin'] }], ['sapper', 4, 2], ['runner', 4, 3], ['banner', 5, 5]], [['runner', 0, 4], ['banner', 0, 0]],
    { player: { bedlam: 1, masksHold: 1 } });
  s.phase = 'deploy';
  Engine.startBattle(s, {});
  const major = s.pieces[0];
  assert.equal(major.revealed, true);
  assert.equal(major.mask, null);
  assert.equal(Engine.viewFor(s, 'enemy').pieces.find(x => x.id === major.id).type, 'major');
  assert.ok(s.pieces.some(p => p.owner === 'player' && !p.revealed && p.mask), 'a hidden soldier puts on another face');
});

test('the Lamplighters: no wire, so nothing that needs the wire is dealt them', () => {
  const wire = Object.keys(C.RELICS).filter(id => C.RELICS[id].needs === 'wire');
  assert.ok(wire.length > 0);
  for (const variant of [false, true]) {
    const run = Run.newRun({ seed: 5, start: 'watch', variant, unlocks: 'all' });
    run.act = 3;
    assert.equal(Run.startOf(run).signature ? Run.startOf(run).signature.id : null, variant ? null : 'drawWire');
    for (const id of wire) assert.equal(Run.relicOpen(run, C.RELICS[id]), !variant, `${id} (variant ${variant})`);
  }
});

test('the Rat Pit: no piece above a 4 among the Changed or the spoils', () => {
  const run = Run.newRun({ seed: 5, start: 'kennel', variant: true, unlocks: 'all' });
  let seen = 0;
  for (let nonce = 0; nonce < 120; nonce++) {
    run.pos = nonce;
    const d = Run.readingDraw(run, 'changed', nonce);
    for (const r of (d && d.draft) || []) { seen++; assert.ok(INFO[r.type].rank <= 4 || !INFO[r.type].mover, `a Changed ${r.type}`); }
  }
  run.act = 2;
  for (let p = 0; p < 120; p++) {
    run.pos = p;
    for (const o of Run.rewardOptions(run, 'elite')) if (o.kind === 'unit') { seen++; assert.ok(INFO[o.type].rank <= 4 || !INFO[o.type].mover, `a spoil ${o.type}`); }
  }
  assert.ok(seen > 0);
});

test('the Long Firm: every recruit card is a purchase, the Shipping Office\'s, the Hangman\'s and the stair\'s too', () => {
  const run = Run.newRun({ seed: 7, start: 'burglars', variant: true, unlocks: 'all' });
  run.act = 3;
  for (const k of ['specialist', 'assassin']) {
    run.catalogOwed = { [k]: 1 };
    run.screen = 'reward';
    run.pending = { options: [{ kind: 'relic', id: 'pallid_mask', lane: 'relic' }], draft: false };
    Run.chooseReward(run, null);
    const units = run.pending.options.filter(o => o.kind === 'unit');
    assert.ok(units.length > 0, k);
    for (const o of units) assert.ok(o.loyalty > 0, `${k}: ${o.type} is free`);
    const s0 = run.silver, price = run.pending.options[0].loyalty;
    assert.ok(Run.chooseReward(run, 0));
    assert.equal(run.silver, s0 - price);
  }
  Run.openStair(run);
  for (const o of run.pending.offers) assert.ok(o.loyalty > 0, `the stair: ${o.type} is free`);
  // The expedition itself recruits for nothing, as it always has.
  const plain = Run.newRun({ seed: 7, start: 'burglars', unlocks: 'all' });
  plain.act = 3;
  Run.openStair(plain);
  for (const o of plain.pending.offers) assert.ok(!o.loyalty);
});

test('a variant\'s rules are printed as it plays them: its own doctrine, track and signature', () => {
  const lines = (start, variant) => {
    const run = firstFight(start, variant);
    return C.rulesInForce({ g: run.fight.game, startId: run.startId, variant: !!run.variant, relics: run.relics, boss: null, act: run.act }).yours.map(x => x.name);
  };
  assert.ok(lines('asylum', true).includes('Bedlam'));
  assert.ok(!lines('asylum', true).includes('Unreadable'));
  assert.ok(lines('asylum', false).includes('Unreadable'));
  assert.ok(!lines('dig', true).includes('The Shaft'));
  assert.ok(lines('dig', false).includes('The Shaft'));
  assert.ok(lines('order', true).includes('The choir'));
  assert.ok(!lines('watch', true).includes('Draw the Wire'));
  // The base expedition, with no variant asked, prints its own.
  assert.ok(C.rulesInForce({ g: firstFight('order', false).fight.game, startId: 'order', relics: [], boss: null, act: 1 }).yours.some(x => x.name === 'The tide gives back'));
});

test('the Hollow Choir: the fallen rise on their own back row, and stay down where it is full', () => {
  const play = full => {
    const back = full ? [0, 1, 2, 3, 4, 5].map(c => ['mine', 5, c]) : [];
    const s = board([['sapper', 3, 0], ['major', 4, 4], ...back, ['banner', 4, 5]], [['captain', 2, 0], ['runner', 0, 4], ['runner', 0, 5], ['banner', 0, 0]],
      { player: { hollowChoir: 1 } });
    Engine.applyMove(s, { pieceId: 'p0', r: 2, c: 0 });   // the sapper falls to the captain
    Engine.applyMove(s, { pieceId: 'e1', r: 1, c: 4 });
    Engine.applyMove(s, { pieceId: 'p1', r: 4, c: 3 });   // its side's next turn ends
    return Engine.byId(s, 'p0');
  };
  const rose = play(false);
  assert.equal(rose.alive, true);
  assert.equal(rose.r, 5);
  assert.equal(rose.revealed, true);
  assert.equal(play(true).alive, false);
});
