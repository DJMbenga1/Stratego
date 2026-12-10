'use strict';
/* The occult overhaul's Milestone 2 (docs/OCCULT_OVERHAUL.md): the eight new mutations in a fight (js/occult.js and the
 * engine's hooks), their prices paid by the run, and where they may join a soldier. Built positions on the 6x6
 * skirmish board (lakes at (2,1) (3,1) (2,4) (3,4)); the player's back row is row 5. No flag: every rule here is the game's. */
const test = require('node:test');
const assert = require('node:assert/strict');
const Engine = require('../js/engine.js');
const C = require('../js/content.js');
const Run = require('../js/run.js');

function hand(player, enemy, mods) {
  const s = Engine.createGame('skirmish');
  s.pieces = [];
  const mk = (id, owner, [type, r, c, extra]) => Object.assign({ id, owner, type, r, c, alive: true, revealed: true, seen: 'fight', mask: null, moved: false, movedFar: false,
    far: 0, steps: 0, lastFrom: null, quirks: [], moveOnce: 0, kills: 0, unit: owner === 'player' ? 'u' + id : null }, extra || {});
  player.forEach((x, i) => s.pieces.push(mk('p' + i, 'player', x)));
  enemy.forEach((x, i) => s.pieces.push(mk('e' + i, 'enemy', x)));
  const free = [[0, 5], [0, 4], [1, 5], [0, 0]].find(([r, c]) => !s.pieces.some(p => p.r === r && p.c === c));
  s.pieces.push(mk('ez', 'enemy', ['warlord', free[0], free[1]]));
  s.phase = 'battle';
  s.turn = 'player';
  Object.assign(s.mods.player, { xf_grants: 1 }, mods || {});
  Engine.fillUses(s);
  return s;
}
const go = (s, id, r, c) => Engine.applyMove(s, { pieceId: id, r, c });
const armed = s => (s.extra.player && s.extra.player.armed) ? s.extra.player : null;
const bank = s => (s.memo.player && s.memo.player.bank) || [];
const Q = (...q) => ({ quirks: q });
const hidden = { revealed: false, seen: null };
const movesOf = (s, id) => Engine.movesFor(s, Engine.byId(s, id));
// The pixel icons (js/art-icons.js, a browser script that writes FD.SpriteData on its root).
const ICONS = (() => { const root = { FD: {} }; new Function('self', require('fs').readFileSync(require('path').join(__dirname, '../js/art-icons.js'), 'utf8').replace(/\}\)\(typeof self[^)]*\);\s*$/, '})(self);'))(root); return root.FD.SpriteData; })();
const NEW = ['phaseFlesh', 'predatoryLimbs', 'secondHeart', 'longArm', 'stoneBones', 'secondArm', 'unblinking', 'broodWithin'];

test('the eight new mutations: printed, priced, a pixel icon each, one copy only, and flesh alone', () => {
  for (const id of NEW) {
    const m = C.MUTATIONS[id];
    assert.ok(m && m.name && m.text && m.price >= 10, id);
    assert.ok(m.flesh, id + ' is a change of the flesh');
    assert.equal(m.stack.kind, 'custom'); assert.equal(m.stack.max, 1);
    assert.ok(C.QUIRKS[id] && C.QUIRKS[id].only === 'mutation', id + ' is a mutation, never an ability');
    assert.ok(Engine.MUTATION_IDS.includes(id));
    assert.ok(ICONS[m.icon] && ICONS[m.icon].rows.length === 12 && ICONS[m.icon].rows.every(r => r.length === 12), id + ' has its 12x12 icon');
  }
  assert.equal(new Set(NEW.map(id => C.MUTATIONS[id].icon)).size, NEW.length, 'an icon of its own each');
  // Where they may join: a mover, never a Works machine, never twice, never against what it excludes.
  assert.ok(C.mutationFits('secondArm', 'major', 'grandarmy', []));
  assert.ok(!C.mutationFits('secondArm', 'banner', 'grandarmy', []), 'never a piece that cannot move');
  const machine = C.STARTS.works.machines[0];
  assert.ok(!C.mutationFits('secondArm', machine, 'works', []), 'never one of the Works’ machines');
  assert.ok(C.mutationFits('gills', machine, 'works', []), 'the first four still join any mover');
  assert.ok(!C.mutationFits('secondArm', 'major', 'grandarmy', ['secondArm']));
  assert.ok(!C.mutationFits('stoneBones', 'major', 'grandarmy', ['phaseFlesh']));
  assert.ok(!C.mutationFits('phaseFlesh', 'major', 'grandarmy', ['stoneBones']));
});

test('Phase Flesh steps through a friendly mover beside it, never through a horror or a trap', () => {
  const s = hand([['major', 5, 2, Q('phaseFlesh')], ['runner', 4, 2]], [['colonel', 0, 2]]);
  const through = movesOf(s, 'p0').filter(m => m.phase);
  assert.deepEqual(through.map(m => [m.r, m.c]), [[3, 2]]);
  go(s, 'p0', 3, 2);
  assert.deepEqual([Engine.byId(s, 'p0').r, Engine.byId(s, 'p0').c], [3, 2]);
  assert.ok(!Engine.byId(s, 'p0').movedFar, 'as one step');
  const t = hand([['major', 5, 2, Q('phaseFlesh')], ['mine', 4, 2]], [['colonel', 0, 2]]);
  assert.ok(!movesOf(t, 'p0').some(m => m.phase), 'never through a trap');
  const u = hand([['major', 5, 2, Q('phaseFlesh')]], [['runner', 4, 2]]);
  assert.ok(!movesOf(u, 'p0').some(m => m.phase), 'never through a horror');
  const plain = hand([['major', 5, 2], ['runner', 4, 2]], [['colonel', 0, 2]]);
  assert.ok(!movesOf(plain, 'p0').some(m => m.phase));
});

test('Predatory Limbs: after a kill, one square more without attacking, once a turn; it never draws back', () => {
  const s = hand([['major', 4, 2, Q('predatoryLimbs')]], [['runner', 3, 2], ['seer', 0, 2]]);
  go(s, 'p0', 3, 2);
  const x = armed(s);
  assert.equal(x && x.src, 'predatoryLimbs');
  assert.ok(x.noAttack && x.oneStep);
  const after = hand([['major', 4, 2]], [['runner', 3, 2], ['seer', 0, 2]]);
  go(after, 'p0', 3, 2);
  assert.ok(!armed(after), 'no mutation, no step');
  assert.equal(Engine.abilityHeld(s, Engine.byId(s, 'p0'), 'predatoryLimbs'), true);
});

test('Second Heart: the first fall stands it up on the back row; the second is for good', () => {
  const s = hand([['major', 4, 2, Q('secondHeart')], ['runner', 5, 5]], [['colonel', 3, 2], ['seer', 0, 2]]);
  go(s, 'p0', 3, 2);
  const p = Engine.byId(s, 'p0');
  assert.ok(p.alive, 'it stands up again');
  assert.equal(p.r, 5, 'on its back row');
  s.turn = 'player';
  const foe = Engine.byId(s, 'e0');
  foe.r = p.r - 1; foe.c = p.c;
  if (Engine.pieceAt(s, foe.r, foe.c) && Engine.pieceAt(s, foe.r, foe.c) !== foe) Engine.pieceAt(s, foe.r, foe.c).alive = false;
  go(s, 'p0', foe.r, foe.c);
  assert.ok(!Engine.byId(s, 'p0').alive, 'the second fall is for good');
});

test('the Long Arm attacks over one empty square and takes the square it wins', () => {
  const s = hand([['major', 5, 2, Q('longArm')]], [['runner', 3, 2], ['seer', 0, 2]]);
  const reach = movesOf(s, 'p0').filter(m => m.reach);
  assert.deepEqual(reach.map(m => [m.r, m.c, m.attack]), [[3, 2, 'e0']]);
  go(s, 'p0', 3, 2);
  assert.ok(!Engine.byId(s, 'e0').alive);
  assert.deepEqual([Engine.byId(s, 'p0').r, Engine.byId(s, 'p0').c], [3, 2]);
  const blocked = hand([['major', 5, 2, Q('longArm')], ['runner', 4, 2]], [['runner', 3, 2], ['seer', 0, 2]]);
  assert.ok(!movesOf(blocked, 'p0').some(m => m.reach), 'never over a piece');
  const empty = hand([['major', 5, 2, Q('longArm')]], [['seer', 0, 2]]);
  assert.ok(!movesOf(empty, 'p0').some(m => m.reach), 'it reaches only to attack');
});

test('Stone Bones defends a rank higher, and rests the turn after it attacks', () => {
  const s = hand([['major', 4, 2, Q('stoneBones')]], [['major', 3, 2], ['seer', 0, 2]]);
  s.turn = 'enemy';
  go(s, 'e0', 4, 2);
  assert.ok(Engine.byId(s, 'p0').alive, 'a 4 that defends as a 5');
  assert.ok(!Engine.byId(s, 'e0').alive);
  // A step tires it not (Milestone 6: the rest follows a blow).
  const w = hand([['major', 4, 0, Q('stoneBones')], ['runner', 5, 5]], [['seer', 0, 2]]);
  go(w, 'p0', 4, 1);
  w.turn = 'player';
  assert.ok(movesOf(w, 'p0').length > 0, 'it walks on after a step');
  const r = hand([['major', 4, 0, Q('stoneBones')], ['runner', 5, 5]], [['seer', 4, 1], ['seer', 0, 2]]);
  go(r, 'p0', 4, 1);
  assert.ok(!Engine.byId(r, 'e0').alive, 'its attack won');
  r.turn = 'player';
  assert.equal(r.moves.player, 1);
  assert.equal(movesOf(r, 'p0').length, 0, 'it rests the next turn');
  r.moves.player += 1;
  assert.ok(movesOf(r, 'p0').length > 0, 'and moves the turn after');
});

test('the Second Arm: once a fight, after it wins an attack, go again (another turn’s two actions, by any pieces)', () => {
  const s = hand([['major', 4, 2, Q('secondArm')], ['captain', 5, 0]], [['runner', 3, 2], ['sapper', 2, 2], ['seer', 0, 2]], { coord: 1 });
  go(s, 'p0', 3, 2);
  assert.ok(!Engine.byId(s, 'e0').alive, 'its attack won');
  assert.equal(Engine.coordAllowance(s, 'player'), 4, 'the turn holds another pair');
  assert.ok(!armed(s), 'no extra action is armed: the baseline holds it');
  go(s, 'p1', 4, 0);
  assert.equal(s.turn, 'player', 'the go again is still to come');
  const ev = go(s, 'p0', 2, 2);
  assert.equal(ev.againTaken, 'secondArm', 'the piece that acted acts again, and the go again is taken');
  assert.ok(!Engine.byId(s, 'e1').alive);
  assert.equal(Engine.coordAllowance(s, 'player'), 4, 'once a fight: a second win gives no more');
  go(s, 'p1', 4, 1);
  assert.equal(s.turn, 'enemy', 'the pair is spent, and the turn passes');
  // Under the classic rules (one move a turn) go again is one more move, a tactical action, by any piece.
  const k = hand([['major', 4, 2, Q('secondArm')]], [['runner', 3, 2], ['seer', 0, 2]]);
  go(k, 'p0', 3, 2);
  assert.equal(armed(k) && armed(k).src, 'secondArm');
  assert.equal(armed(k).type, 'tactical');
  assert.ok(!armed(k).lock, 'any piece');
});

test('go again after a pair that cannot be finished: the pair is passed and the go again begins', () => {
  const s = hand([['major', 4, 2, Q('secondArm')]], [['runner', 3, 2], ['sapper', 2, 2], ['seer', 0, 2]], { coord: 1 });
  go(s, 'p0', 3, 2);
  assert.equal(s.turn, 'player', 'no other piece can take the maneuver: it is passed, and the go again waits');
  const ev = go(s, 'p0', 2, 2);
  assert.equal(ev.againTaken, 'secondArm');
  assert.equal(s.turn, 'enemy', 'no other piece for the pair’s second: the turn passes');
});

test('the horrors never go again', () => {
  const s = hand([['major', 4, 2]], [['runner', 3, 2], ['seer', 0, 2]], { coord: 1 });
  s.turn = 'enemy';
  assert.ok(!Engine.againOpen(s, 'enemy'));
  assert.ok(Engine.againOpen(Object.assign({}, s, { turn: 'player' }), 'player'));
});

test('the Unblinking keeps a Recon for another horror when its look is the first of one, once a turn', () => {
  const s = hand([['major', 4, 2, Q('unblinking')]], [['runner', 3, 2, hidden], ['sapper', 4, 3, hidden], ['seer', 0, 2]], { probe: 2, keptLooks: 1 });
  Engine.fillUses(s);
  const ev = Engine.useAction(s, 'player', 'probe', { by: 'p0', at: 'e0' });
  assert.ok(ev);
  const b = bank(s);
  assert.deepEqual(b.map(x => [x.src, x.type, x.not]), [['unblinking', 'recon', 'e0']]);
  const ts = Engine.ACTIONS.drawBanked.targets(Engine.viewFor(s, 'player'), 'player');
  assert.ok(ts.length && ts.every(t => t.at !== 'e0'), 'the kept look is for another horror');
  // A second first look the same turn keeps nothing more.
  const ev2 = Engine.useAction(s, 'player', 'drawBanked', ts[0]);
  assert.ok(ev2);
  assert.equal(bank(s).length, 0);
  // A look at a horror already pencilled teaches nothing new and keeps nothing.
  const t = hand([['major', 4, 2, Q('unblinking')]], [['runner', 3, 2, hidden], ['sapper', 4, 3, hidden], ['seer', 0, 2]], { probe: 1 });
  t.facts = { player: { e0: ['runner'] }, enemy: {} };
  Engine.fillUses(t);
  assert.ok(Engine.useAction(t, 'player', 'probe', { by: 'p0', at: 'e0' }));
  assert.equal(bank(t).length, 0);
});

test('the Brood Within: the host’s first fall leaves a shown 2 of the brood beside it, for that fight only', () => {
  const s = hand([['major', 4, 2, Q('broodWithin')], ['runner', 5, 5]], [['colonel', 3, 2], ['seer', 0, 2]]);
  go(s, 'p0', 3, 2);
  assert.ok(!Engine.byId(s, 'p0').alive);
  const brood = s.pieces.filter(p => p.owner === 'player' && p.temp && p.alive);
  assert.equal(brood.length, 1);
  assert.equal(brood[0].type, 'runner');
  assert.ok(brood[0].revealed);
  assert.ok(!brood[0].unit, 'never a soldier of the roster');
  assert.ok(Math.abs(brood[0].r - 3) + Math.abs(brood[0].c - 2) <= 1 || brood[0].r >= 4, 'beside where it fell');
});

/* ---------- The run: the prices and the grief ---------- */
function runWith(quirks, sanity) {
  const run = Run.newRun({ seed: 7, start: 'grandarmy' });
  run.newFloor = false;
  const node = Run.availableNodes(run).map(id => Run.nodeById(run, id)).find(n => n.kind === 'fight') || Run.nodeById(run, Run.availableNodes(run)[0]);
  run.map.rows.forEach(r => r.forEach(n => { if (n.id === node.id) n.kind = 'fight'; }));
  Run.enterNode(run, node.id);
  Run.lockLineup(run);
  Run.beginFight(run);
  const s = hand([['major', 4, 2, Q(...quirks)]], [['runner', 3, 2], ['sapper', 2, 2], ['seer', 0, 2]]);
  s.pieces[0].unit = run.army.find(u => u.type === 'major').uid;
  run.fight.game = s;
  run.sanity = sanity; run.maxSanity = 40;
  return run;
}

test('the Second Arm is paid when its go again is taken, and offered only while the purse holds the price and more', () => {
  const run = runWith(['secondArm'], 20);
  const g = run.fight.game;
  g.mods.player.coord = 1;
  const before = run.sanity;
  Run.playerMove(run, { pieceId: 'p0', r: 3, c: 2 });
  assert.equal(Engine.coordAllowance(g, 'player'), 4, 'go again is given');
  assert.equal(run.sanity, before, 'nothing is paid until the go again is taken');
  Run.playerMove(run, { pieceId: 'p0', r: 2, c: 2 });
  assert.equal(before - run.sanity, C.MUTATIONS.secondArm.cost, 'the price is paid as the go again’s first action is taken');
  const poor = runWith(['secondArm'], C.MUTATIONS.secondArm.cost);
  poor.fight.game.mods.player.coord = 1;
  Run.playerMove(poor, { pieceId: 'p0', r: 3, c: 2 });
  assert.equal(Engine.coordAllowance(poor.fight.game, 'player'), 2, 'never given when it would spend the last of the purse');
});

test('a mutation’s grief: Second Heart’s on its first fall only, the Brood Within’s on every fall', () => {
  const run = Run.newRun({ seed: 7, start: 'grandarmy' });
  const heart = Run.tollParts(run, 'major', ['secondHeart'], false, false);
  const again = Run.tollParts(run, 'major', ['secondHeart'], false, true);
  const plain = Run.tollParts(run, 'major', [], false, false);
  assert.equal(heart.mutation - again.mutation, C.MUTATIONS.secondHeart.grief);
  assert.equal(heart.base, plain.base);
  const brood = Run.tollParts(run, 'major', ['broodWithin'], false, true);
  assert.equal(brood.mutation, C.MUTATION.grief + C.MUTATIONS.broodWithin.grief);
});

test('the Long Arm never stands on the back row: set on the front, and the lineup refuses more than the front holds', () => {
  const run = Run.newRun({ seed: 7, start: 'grandarmy' });
  run.newFloor = false;
  const node = Run.availableNodes(run).map(id => Run.nodeById(run, id)).find(n => n.kind === 'fight') || Run.nodeById(run, Run.availableNodes(run)[0]);
  run.map.rows.forEach(r => r.forEach(n => { if (n.id === node.id) n.kind = 'fight'; }));
  Run.enterNode(run, node.id);
  const movers = run.army.filter(u => Engine.INFO[u.type].mover);
  movers[0].quirks.push('longArm');
  assert.equal(Run.lockWhy(run), null, 'one is no trouble');
  Run.lockLineup(run);
  Run.beginFight(run);
  const g = run.fight.game, p = g.pieces.find(x => x.owner === 'player' && x.unit === movers[0].uid);
  assert.ok(p, 'it fields');
  assert.equal(p.r, g.rows - g.deployRows, 'on the front row');
  const many = Run.newRun({ seed: 7, start: 'grandarmy' });
  many.newFloor = false;
  const n2 = Run.availableNodes(many).map(id => Run.nodeById(many, id)).find(n => n.kind === 'fight') || Run.nodeById(many, Run.availableNodes(many)[0]);
  many.map.rows.forEach(r => r.forEach(n => { if (n.id === n2.id) n.kind = 'fight'; }));
  Run.enterNode(many, n2.id);
  for (const u of many.army) if (Engine.INFO[u.type].mover) u.quirks.push('longArm');
  const fielded = many.fight.lineup.filter(uid => Engine.INFO[many.army.find(u => u.uid === uid).type].mover).length;
  if (fielded > many.fight.board.cols || fielded > 7) assert.match(Run.lockWhy(many), /Long Arm/);
});

test('the Unblinking’s kept Recon is paid as it is drawn', () => {
  const run = runWith(['unblinking'], 20);
  const g = run.fight.game;
  for (const e of g.pieces) if (e.owner === 'enemy' && e.id !== 'ez') { e.revealed = false; e.seen = null; }
  g.pieces.find(e => e.id === 'e1').r = 4; g.pieces.find(e => e.id === 'e1').c = 3;
  g.mods.player.probe = 1; g.mods.player.keptLooks = 1;
  Engine.fillUses(g);
  assert.ok(Run.useAction(run, 'probe', { by: 'p0', at: 'e0' }));
  assert.equal(run.sanity, 20, 'the look itself is the probe’s');
  const ts = Engine.ACTIONS.drawBanked.targets(Engine.viewFor(g, 'player'), 'player');
  assert.ok(ts.length);
  assert.ok(Run.useAction(run, 'drawBanked', ts[0]));
  assert.equal(20 - run.sanity, C.MUTATIONS.unblinking.cost);
});

/* ---------- The Reading Room (Milestone 2): drafts, rooms, and stock in every state of mind ---------- */
function room(seed, start, sanity, act) {
  const run = Run.newRun({ seed, start: start || 'grandarmy' });
  if (act) run.act = act;
  if (sanity != null) run.sanity = sanity;
  return run;
}
const setShelf = (run, card) => { run.screen = 'reading'; run.pending = { types: [card.kind], shelves: [card], sold: [], rerolls: 0 }; };

test('a mutation draft: two (three while Lucid) the roster can take; you pick the mutation, then the soldier', () => {
  const run = room(3, 'grandarmy', 40);
  run.maxSanity = 40;
  setShelf(run, Run.readingDraw(run, 'mutation', 0));
  const card = run.pending.shelves[0];
  assert.equal(Run.mindOf(run), 'lucid');
  assert.equal(card.draft.length, 3);
  assert.equal(new Set(card.draft).size, 3, 'distinct');
  run.sanity = 20;
  assert.equal(Run.readingDraw(run, 'mutation', 0).draft.length, 2, 'two while steady');
  const id = card.draft[0], u = Run.mutationRecipients(run, id)[0], price = Run.readingPrice(run, 0, { id });
  assert.equal(price, C.MUTATIONS[id].price);
  assert.equal(Run.buyReading(run, 0), null, 'a draft needs a pick');
  assert.equal(Run.buyReading(run, 0, { id }), null, 'and a soldier');
  const bench = run.army.find(x => !Run.mutationRecipients(run, id).includes(x));
  if (bench) assert.equal(Run.buyReading(run, 0, { id, uid: bench.uid }), null, 'only a soldier that can take it');
  const before = run.sanity;
  assert.equal(Run.buyReading(run, 0, { id, uid: u.uid }), C.MUTATIONS[id].name);
  assert.ok(u.quirks.includes(id));
  assert.equal(before - run.sanity, price, 'its own price, once');
  assert.equal(Run.buyReading(run, 0, { id: card.draft[1], uid: u.uid }), null, 'the draft is spent');
  assert.equal(run.sanityAccounts.kinds.spend.n >= 1, true);
});

test('the drafts are kept: a save keeps them, and reopening the room redraws nothing', () => {
  const run = room(9);
  const node = Run.allNodes(run).find(n => n.kind === 'reading');
  run.pos = node.id;
  Run.openReading(run);
  const first = JSON.stringify(run.pending.shelves);
  const saved = Run.sanitize(JSON.parse(JSON.stringify(run)));
  assert.equal(JSON.stringify(saved.pending.shelves), first, 'a save keeps the drafts');
  Run.openReading(run);
  assert.equal(JSON.stringify(run.pending.shelves), first, 'the same room, the same shelves');
});

test('the Changed: a draft of recruits of flesh, priced by rank and what they carry; the Works never gets a machine', () => {
  for (const start of Object.keys(C.STARTS)) for (let seed = 1; seed <= 12; seed++) {
    const run = room(seed, start, 20, 1 + (seed % 5));
    const card = Run.readingDraw(run, 'changed', seed);
    assert.equal(card.draft.length, 2, start);
    for (const rec of card.draft) {
      assert.ok(Engine.INFO[rec.type].mover, rec.type);
      assert.ok(!(C.STARTS[start].machines || []).includes(rec.type), start + ' ' + rec.type + ' is flesh');
      const muts = rec.quirks.filter(q => C.MUTATIONS[q]), abs = rec.quirks.filter(q => !C.MUTATIONS[q]);
      assert.ok(muts.length >= 1 && abs.length >= 1, JSON.stringify(rec));
      assert.equal(new Set(muts).size, muts.length);
      for (const q of abs) assert.ok(C.QUIRKS[q].fits(rec.type) && !C.QUIRKS[q].curse, q);
      assert.ok(!(muts.includes('phaseFlesh') && muts.includes('stoneBones')));
    }
  }
  // The price: rank 1 with one of each is 9, rank 3 is 12, rank 5 is 15 (the brief's examples); each more adds.
  assert.equal(C.changedPrice({ type: 'assassin', quirks: ['fleet', 'paleHunger'] }), 9);
  assert.equal(C.changedPrice({ type: 'sapper', quirks: ['slayer', 'manyJointed'] }), 12);
  assert.equal(C.changedPrice({ type: 'colonel', quirks: ['iron', 'lidless'] }), 15);
  assert.equal(C.changedPrice({ type: 'colonel', quirks: ['iron', 'lidless', 'gills'] }), 15 + C.CHANGED.perMutation);
  const run = room(4, 'grandarmy', 30);
  const card = Run.readingDraw(run, 'changed', 0);
  setShelf(run, card);
  const n = run.army.length, before = run.sanity, price = Run.readingPrice(run, 0, 1);
  assert.equal(Run.buyReading(run, 0), null, 'a draft needs a pick');
  assert.ok(Run.buyReading(run, 0, 1));
  assert.equal(run.army.length, n + 1);
  const u = run.army[run.army.length - 1];
  assert.equal(u.type, card.draft[1].type);
  for (const q of card.draft[1].quirks) assert.ok(u.quirks.includes(q), q);
  assert.equal(before - run.sanity, price);
  assert.equal(Run.buyReading(run, 0, 0), null, 'one recruit a draft');
});

test('the Reading Rooms: half plain, half with a leaning, each stocked by its own; every state of mind keeps a shelf to grow by', () => {
  const kinds = {}, seen = new Set();
  for (let seed = 1; seed <= 30; seed++) {
    const run = room(seed, 'grandarmy');
    for (const node of Run.allNodes(run).filter(n => n.kind === 'reading')) {
      const lean = Run.readingRoom(run, node) || 'plain';
      kinds[lean] = (kinds[lean] || 0) + 1;
      run.pos = node.id;
      for (const [sanity, mind] of [[run.maxSanity, 'lucid'], [20, 'steady'], [8, 'shaken'], [0, 'broken']]) {
        run.sanity = sanity;
        assert.equal(Run.mindOf(run), mind);
        Run.openReading(run);
        const t = run.pending.types;
        seen.add(lean + ':' + t[0]);
        assert.equal(run.pending.room, Run.readingRoom(run, node));
        if (mind === 'broken' || mind === 'shaken') {
          assert.equal(t[0], 'sell');
          assert.ok(t.length >= 2 && t.slice(1).some(k => k !== 'sell'), 'a progression shelf beside the sale');
        } else {
          // Three shelves, and the tactic shelf after them (docs/ENGINE_REWORK.md section 8).
          assert.equal(t.length, 4);
          assert.equal(t[3], 'tactic');
          if (lean !== 'plain') assert.equal(t[0], C.READING_ROOMS[lean].shelves[0] === 'pact' && run.act < 2 ? 'bargain' : C.READING_ROOMS[lean].shelves[0], lean);
        }
      }
    }
  }
  for (const k of ['plain', 'anatomist', 'archive', 'lectern', 'bargains']) assert.ok(kinds[k] > 0, k);
  assert.ok(kinds.plain > 0.3 * Object.values(kinds).reduce((a, b) => a + b, 0), 'about half are plain');
  assert.equal(Run.readingRoom(room(1), { kind: 'shop', id: 'x' }), null);
});

test('Broken: a bargain pays, and the progression shelf beside it may be bought in the same visit at its ordinary price', () => {
  for (let seed = 1; seed <= 40; seed++) {
    const run = room(seed);
    run.sanity = 0;
    Run.openReading(run);
    const sale = C.BARGAINS[run.pending.shelves[0].id].price;
    const next = run.pending.shelves[1];
    if (!next || next.kind !== 'rite') continue;
    assert.ok(Run.readingWhy(run, 1), 'nothing is free at nought');
    assert.ok(Run.buyReading(run, 0));
    assert.equal(run.sanity, -sale);
    if (run.sanity > Run.readingPrice(run, 1)) { assert.ok(Run.buyReading(run, 1)); return; }
  }
  assert.fail('no seed showed a rite beside a sale that the sale could pay for');
});

test('the Changed among the spoils: under the reward economy, from Floor II, an elite or a master may offer one for sanity', () => {
  let found = null;
  for (let seed = 1; seed <= 60 && !found; seed++) {
    const run = Run.newRun({ seed, start: 'grandarmy' });
    run.flags = Object.assign({}, run.flags, { rewardEconomy: 1 });
    run.act = 2; run.sanity = 30; run.pos = 'n' + seed;
    const cards = Run.battleRewardOptions(run, 'boss');
    const ch = cards.find(o => o.changed);
    if (ch) found = { run, ch };
  }
  assert.ok(found, 'a master offers one of the Changed');
  const { run, ch } = found;
  assert.ok(ch.sanity >= 9 && ch.quirks.some(q => C.MUTATIONS[q]));
  run.sanity = ch.sanity;
  assert.match(Run.offerWhy(run, ch), /sanity/);
  run.sanity = ch.sanity + 5;
  const n = run.army.length;
  assert.ok(Run.takeOffer(run, ch));
  assert.equal(run.army.length, n + 1);
  assert.equal(run.sanity, 5);
  const plain = Run.newRun({ seed: 3, start: 'grandarmy' });
  plain.flags = Object.assign({}, plain.flags, { rewardEconomy: 0 });
  plain.act = 3;
  for (let i = 0; i < 10; i++) { plain.pos = 'm' + i; assert.ok(!Run.battleRewardOptions(plain, 'boss').some(o => o.changed), 'the classic rewards keep their cards'); }
});
