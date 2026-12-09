'use strict';
/* The expedition audit's additions (docs/EXPEDITION_AUDIT.md, 8 December 2026): the Grand Army's morale, diagonal
 * support, Volley and Mentioned in dispatches; the Dig's artefacts and dig site; the Watch's cache and strongroom; the
 * Kennel's Scent; the Works' haunting and steam per action; the events only one expedition sees. */
const test = require('node:test');
const assert = require('node:assert/strict');
const Engine = require('../js/engine.js');
const AI = require('../js/ai.js');
const C = require('../js/content.js');
const Run = require('../js/run.js');
const { INFO } = Engine;

// A battle-phase game from a compact layout (as test/combat.test.js), with mods for each side and combat rules.
function setup(player, enemy, mods = {}, combat = {}) {
  const P = Engine.PRESETS.skirmish;
  const s = Engine.createGame(Object.assign({}, P, { armies: { player: P.army, enemy: P.army }, combat }));
  s.pieces = [];
  let i = 0;
  for (const [type, r, c, x] of player) s.pieces.push(Object.assign(piece('p' + i++, 'player', type, r, c), x || {}));
  i = 0;
  for (const [type, r, c, x] of enemy) s.pieces.push(Object.assign(piece('e' + i++, 'enemy', type, r, c), x || {}));
  for (const side of ['player', 'enemy']) {
    s.armies[side] = {};
    for (const p of s.pieces) if (p.owner === side) s.armies[side][p.type] = (s.armies[side][p.type] || 0) + 1;
  }
  Object.assign(s.mods.player, mods.player || {});
  Object.assign(s.mods.enemy, mods.enemy || {});
  s.phase = 'battle'; s.turn = 'player';
  Engine.fillUses(s);
  return s;
}
function piece(id, owner, type, r, c) {
  return { id, owner, type, r, c, alive: true, revealed: false, mask: null, moved: false, movedFar: false,
    lastFrom: null, quirks: [], moveOnce: 0, kills: 0, unit: null, withdraws: 0, withdrawFrom: [] };
}
const byId = (s, id) => Engine.byId(s, id);

/* ---------- The Grand Army ---------- */
test('Formation: the Grand Army’s support counts a friend on the defender’s diagonal; others only beside it', () => {
  // A 4 attacks a 5 with a known mover of its own on the 5's diagonal.
  const lay = [['major', 4, 2], ['sapper', 2, 3, { moved: true }], ['banner', 5, 5]], foe = [['colonel', 3, 2], ['banner', 0, 5]];
  const ga = setup(lay, foe, { player: { diagSupport: true } }, { support: true });
  assert.equal(Engine.fightOpts(ga, 'p0', 'e0').attSupport, true);
  assert.equal(Engine.outcome('major', 'colonel', Engine.fightOpts(ga, 'p0', 'e0')), 'both');
  const other = setup(lay, foe, {}, { support: true });
  assert.equal(Engine.fightOpts(other, 'p0', 'e0').attSupport, false);
  // The horrors' estimate reads the same flag on every view.
  for (const side of ['player', 'enemy']) assert.equal(AI.fightFlags(Engine.viewFor(ga, side), byId(ga, 'p0'), byId(ga, 'e0'), {}) & 4, 4, side);
  assert.ok(C.STARTS.grandarmy.mods.diagSupport);
});

test('Morale: a veteran’s kill makes the horrors beside it falter (no attack on their next turn), then it lapses', () => {
  // The veteran colonel (4 kills before this fight, its fifth now) takes the major; a hidden enemy captain stands beside the square.
  const s = setup([['colonel', 4, 2, { career: 4 }], ['banner', 5, 5]], [['major', 3, 2], ['captain', 3, 3], ['runner', 0, 0], ['banner', 0, 5]],
    { player: { morale: true } });
  const ev = Engine.applyMove(s, { pieceId: 'p0', r: 3, c: 2 });
  assert.ok(ev.fired.some(e => e.rule === 'falter'), JSON.stringify(ev.fired.map(e => e.rule)));
  const cap = byId(s, 'e1');
  assert.equal(s.turn, 'enemy');
  assert.ok(Engine.falterNow(s, cap));
  assert.ok(!Engine.movesFor(s, cap).some(m => m.attack), 'no attack while faltering');
  assert.ok(Engine.movesFor(s, cap).length > 0, 'it may still step');
  assert.ok(!Engine.legalMoves(s, 'enemy').some(m => m.pieceId === 'e1' && m.attack));
  // Public: both views see it.
  assert.ok(Engine.falterNow(Engine.viewFor(s, 'player'), Engine.viewFor(s, 'player').pieces.find(p => p.id === 'e1')));
  // After the horrors' turn it may attack again.
  Engine.applyMove(s, { pieceId: 'e2', r: 1, c: 0 });
  assert.equal(Engine.falterNow(s, cap), false);
});

test('Morale: no falter for a piece short of 5 kills, nor without the doctrine; a faltering side is never left stuck', () => {
  assert.equal(Engine.VETERAN, 5);
  // Its fourth kill: short of a veteran.
  const young = setup([['colonel', 4, 2, { career: 3 }], ['banner', 5, 5]], [['major', 3, 2], ['captain', 3, 3], ['banner', 0, 5]], { player: { morale: true } });
  Engine.applyMove(young, { pieceId: 'p0', r: 3, c: 2 });
  assert.equal(Engine.falterNow(young, byId(young, 'e1')), false);
  const none = setup([['colonel', 4, 2, { career: 5 }], ['banner', 5, 5]], [['major', 3, 2], ['captain', 3, 3], ['banner', 0, 5]]);
  Engine.applyMove(none, { pieceId: 'p0', r: 3, c: 2 });
  assert.equal(Engine.falterNow(none, byId(none, 'e1')), false);
  // A faltering horror boxed in with only attacks open keeps them when nothing else of its side can move.
  const box = setup([['colonel', 1, 0], ['major', 0, 1], ['banner', 5, 5]], [['captain', 0, 0, { falter: 1 }], ['banner', 5, 0]], {});
  box.turn = 'enemy';
  assert.ok(Engine.falterNow(box, byId(box, 'e0')));
  assert.ok(Engine.legalMoves(box, 'enemy').some(m => m.attack), 'the falter lapses rather than leave the side stuck');
});

test('Veterans count the descent’s kills: the memory rule reads career and fight kills together', () => {
  const s = setup([['colonel', 4, 2, { career: 4 }], ['banner', 5, 5]], [['major', 3, 2], ['banner', 0, 5]], { player: { memory: true } });
  const ev = Engine.applyMove(s, { pieceId: 'p0', r: 3, c: 2 });
  assert.ok(ev.fired.some(e => e.rule === 'memory' && e.data.kind === 'remember'));
  assert.equal(s.memo.player.memory.major, 1);
  // Its fourth kill is no veteran's: nothing is marked.
  const y = setup([['colonel', 4, 2, { career: 3 }], ['banner', 5, 5]], [['major', 3, 2], ['banner', 0, 5]], { player: { memory: true } });
  const ey = Engine.applyMove(y, { pieceId: 'p0', r: 3, c: 2 });
  assert.ok(!ey.fired.some(e => e.rule === 'memory'));
});

test('Volley: once a fight, a lost attack is followed by a Strike at the same horror from a piece beside it; the order shows', () => {
  const s = setup([['sapper', 4, 2], ['captain', 3, 3], ['major', 2, 1], ['banner', 5, 5]], [['colonel', 3, 2], ['runner', 1, 1], ['runner', 0, 0], ['banner', 0, 5]],
    { player: { orders: true } }, {});
  s.orders = { player: 'volley' };
  const ev = Engine.applyMove(s, { pieceId: 'p0', r: 3, c: 2 });   // the 3 loses to the 5
  assert.ok(ev.fired.some(e => e.rule === 'volley'), JSON.stringify(ev.fired.map(e => e.rule)));
  assert.equal(s.turn, 'player');
  const legal = Engine.legalMoves(s, 'player');
  assert.ok(legal.length && legal.every(m => m.attack === 'e0'), 'a Strike at the colonel alone: ' + JSON.stringify(legal));
  assert.equal(s.memo.player.orders.shown, 'volley');
  // The captain (6) takes the colonel.
  Engine.applyMove(s, legal.find(m => m.pieceId === 'p1'));
  assert.equal(byId(s, 'e0').alive, false);
  assert.ok(Engine.ORDERS.includes('volley'));
});

test('Mentioned in dispatches: a piece with 10 kills teaches another one of its abilities, once a night and once a descent', () => {
  const run = Run.newRun({ start: 'grandarmy', seed: 41 });
  run.screen = 'camp'; run.pending = {};
  const vet = run.army.find(u => u.type === 'major'), pupil = run.army.find(u => u.type === 'sapper');
  vet.quirks.push('steady');
  assert.match(Run.mentionWhy(run, vet.uid), /10 kills/);
  vet.kills = 9;
  assert.match(Run.mentionWhy(run, vet.uid), /10 kills/);
  vet.kills = 10;
  assert.equal(Run.mentionWhy(run, vet.uid), null);
  assert.deepEqual(Run.mentionAbilities(run, vet), ['steady']);
  assert.equal(Run.mentionWhy(run, vet.uid, 'steady', vet.uid), 'Choose another piece to learn it.');
  const before = pupil.quirks.length;
  assert.ok(Run.mention(run, vet.uid, 'steady', pupil.uid));
  assert.equal(pupil.quirks.length, before + 1);
  assert.ok(vet.quirks.includes('steady'), 'the veteran keeps its own');
  assert.ok(vet.mentioned);
  assert.equal(Run.mentionWhy(run, vet.uid), 'One mention a night.');
  run.pending = {};
  assert.equal(Run.mentionWhy(run, vet.uid), 'Mentioned in dispatches already.');
  const dig = Run.newRun({ start: 'dig', seed: 41 });
  dig.screen = 'camp';
  assert.match(Run.mentionWhy(dig, dig.army[0].uid), /Grand Army/);
});

/* ---------- The Dig: its artefacts ---------- */
test('The Smoked Mirror: once a fight, a count of one Volume among the horrors on its row, yours alone', () => {
  const s = setup([['sapper', 4, 2], ['banner', 5, 5]], [['runner', 0, 0], ['banner', 0, 5], ['captain', 1, 2], ['mine', 0, 3]], { player: { smokedMirror: 1 } });
  assert.ok(Engine.canAction(s, 'player', 'smokedMirror'));
  const ev = Engine.useAction(s, 'player', 'smokedMirror', null);
  assert.ok(ev);
  const z = s.zones.player.find(x => x.why === 'smokedMirror');
  assert.deepEqual([z.ids.slice().sort(), z.type, z.n], [['e0', 'e1', 'e3'], 'banner', 1]);
  assert.match(C.zoneLine('enemy', z), /The Smoked Mirror: 1 of these 3 is/);
  // The row is the player's: the horrors' record of the fight never holds it.
  assert.ok(Engine.firedFor(ev, 'player').some(e => e.rule === 'smokedMirror' && e.data.row === 0));
  assert.ok(!Engine.firedFor(ev, 'enemy').some(e => e.rule === 'smokedMirror'));
  assert.equal(Engine.canAction(s, 'player', 'smokedMirror'), false, 'once a fight');
  assert.equal(Engine.canAction(setup([['sapper', 4, 2]], [['runner', 0, 0], ['banner', 0, 5]]), 'player', 'smokedMirror'), false, 'only with the mirror');
});

test('The Miner’s Lamp: its bearer is shown, and a piece of either side that ends a move within two steps of it is shown', () => {
  const s = setup([['sapper', 4, 2], ['runner', 5, 0], ['banner', 5, 5]], [['runner', 1, 2], ['major', 0, 0], ['banner', 0, 5]], { player: { minersLamp: 1 } });
  assert.deepEqual(Engine.ACTIONS.minersLamp.targets(Engine.viewFor(s, 'player'), 'player'), ['p0', 'p1']);
  Engine.useAction(s, 'player', 'minersLamp', 'p0');
  assert.ok(byId(s, 'p0').revealed, 'the bearer pays with its own face');
  assert.ok(Engine.canAction(s, 'player', 'minersLamp'), 'another lamp, for another face');
  assert.deepEqual(Engine.ACTIONS.minersLamp.targets(Engine.viewFor(s, 'player'), 'player'), ['p1']);
  assert.ok(Engine.lampLit(s, 'player', 2, 2) && !Engine.lampLit(s, 'player', 1, 2));
  // Your own soldier walks into the light: shown to the horrors.
  Engine.applyMove(s, { pieceId: 'p1', r: 4, c: 0 });
  assert.ok(byId(s, 'p1').revealed);
  // The horrors' runner steps to (2, 2), two steps from the lamp: shown.
  assert.equal(s.turn, 'enemy');
  const ev = Engine.applyMove(s, { pieceId: 'e0', r: 2, c: 2 });
  assert.ok(byId(s, 'e0').revealed);
  assert.ok(ev.fired.some(e => e.rule === 'minersLamp' && e.data.kind === 'lit'));
  // The lamp goes out with its bearer.
  byId(s, 'p0').alive = false;
  assert.equal(Engine.lampLit(s, 'player', 3, 2), false);
  // Two copies: a lamp lights three steps around it.
  const two = setup([['sapper', 4, 2], ['runner', 5, 0], ['banner', 5, 5]], [['runner', 1, 2], ['banner', 0, 5]], { player: { minersLamp: 2 } });
  Engine.useAction(two, 'player', 'minersLamp', 'p0');
  assert.ok(Engine.lampLit(two, 'player', 1, 2) && !Engine.lampLit(two, 'player', 0, 2));
});

test('The Lead Curse Tablet: a cursed horror fights one rank lower in the clash, the odds and the horrors’ estimate alike', () => {
  const lay = [['major', 4, 2], ['banner', 5, 5]], foe = [['colonel', 3, 2], ['banner', 0, 5]];
  const s = setup(lay, foe, { player: { curseTablet: 1 } });
  assert.equal(Engine.outcome('major', 'colonel', Engine.fightOpts(s, 'p0', 'e0')), 'defender');
  Engine.useAction(s, 'player', 'curseTablet', 'e0');
  assert.equal(byId(s, 'e0').combatMark.curse, -1);
  assert.equal(Engine.outcome('major', 'colonel', Engine.fightOpts(s, 'p0', 'e0')), 'both', 'a 5 cursed fights as a 4');
  // Both views carry the mark (public), so every estimate reads it.
  for (const side of ['player', 'enemy']) assert.equal(Engine.viewFor(s, side).pieces.find(p => p.id === 'e0').combatMark.curse, -1);
  const ev = Engine.applyMove(s, { pieceId: 'p0', r: 3, c: 2 });
  assert.equal(ev.attack.result, 'both');
  // No count: a horror may be cursed again; two copies curse two ranks at once.
  const two = setup(lay, foe, { player: { curseTablet: 2 } });
  Engine.useAction(two, 'player', 'curseTablet', 'e0');
  assert.ok(Engine.canAction(two, 'player', 'curseTablet'));
  Engine.useAction(two, 'player', 'curseTablet', 'e0');
  assert.equal(byId(two, 'e0').combatMark.curse, -4);
  assert.equal(Engine.outcome('major', 'colonel', Engine.fightOpts(two, 'p0', 'e0')), 'attacker');
});

test('The Dig’s finds: artefacts come only from them, a third of the time on the find’s own seed, never to another expedition', () => {
  const run = Run.newRun({ start: 'dig', seed: 7 });
  const ART = Object.keys(C.RELICS).filter(id => C.RELICS[id].artefact);
  assert.deepEqual(ART.sort(), ['curse_tablet', 'miners_lamp', 'smoked_mirror']);
  for (const r of [null, 'common', 'uncommon', 'rare']) assert.ok(!Run.relicPool(run, r).some(id => ART.includes(id)), 'never on an offer');
  for (const id of ART) {
    const R = C.RELICS[id];
    assert.equal(R.party, 'dig');
    assert.ok(R.stack && R.stack.line(2));
    for (const k of Object.keys(R.mods)) assert.equal(Engine.MOD_DEFAULTS[k], 0, k);
    assert.ok(C.RULE_NAMES[Object.keys(R.mods)[0]] && C.RULE_ICON[Object.keys(R.mods)[0]]);
  }
  let got = 0, tries = 0;
  for (let i = 0; i < 60; i++) {
    const before = run.relics.length, id = Run.artefactFor(run, { seed: 1000 + i }, 0);
    tries++;
    if (id) { got++; assert.ok(ART.includes(id)); assert.equal(run.relics.length, before + 1); }
  }
  assert.ok(got > 10 && got < 35, `about a third: ${got} of ${tries}`);
  assert.equal(Run.relicCount(run, 'smoked_mirror') <= 1, true, 'the mirror is never dealt twice');
  // Another expedition is never dealt one.
  const ga = Run.newRun({ start: 'grandarmy', seed: 7 });
  for (let i = 0; i < 30; i++) assert.equal(Run.artefactFor(ga, { seed: 1000 + i }, 0), null);
});

test('The Dig’s artefacts in the run: the mirror and the tablet cost their sanity, refused when it would leave none', () => {
  const run = Run.newRun({ seed: 11, start: 'dig' });
  run.act = 2; run.newFloor = false;
  Run.giveRelic(run, 'smoked_mirror'); Run.giveRelic(run, 'curse_tablet');
  run.map.rows[0][0].kind = 'fight';
  Run.enterNode(run, run.map.rows[0][0].id);
  Run.lockLineup(run);
  Run.beginFight(run);
  const g = run.fight.game;
  if (g.turn !== 'player') return;   // the horrors open: nothing to check this seed
  run.sanity = 20;
  assert.ok(Run.useAction(run, 'smokedMirror', null));
  assert.equal(run.sanity, 14);
  run.sanity = 3;
  const foe = g.pieces.find(p => p.owner === 'enemy' && p.alive);
  assert.match(Run.artefactWhy(run, 'curseTablet'), /more than 3 sanity/);
  assert.match(Run.artefactWhy(run, 'smokedMirror'), /Already looked/);
  assert.equal(Run.useAction(run, 'curseTablet', foe.id), null);
  run.sanity = 9;
  assert.ok(Run.useAction(run, 'curseTablet', foe.id));
  assert.equal(run.sanity, 6);
});

test('The dig site: one fight a floor, only for the Dig; more shelving (the board one region) and four finds', () => {
  for (const seed of [3, 4, 5]) {
    const run = Run.newRun({ start: 'dig', seed });
    const sites = run.map.rows.flat().filter(n => n.digsite);
    assert.equal(sites.length, 1, 'seed ' + seed);
    assert.equal(sites[0].kind, 'fight');
    const ga = Run.newRun({ start: 'grandarmy', seed });
    assert.equal(ga.map.rows.flat().filter(n => n.digsite).length, 0);
  }
  // The shelving: middle rows only, never an Eye, the board still one region.
  const B = Engine.BOARDS.d3b;
  const g = Engine.createGame(Object.assign({}, B, { armies: { player: { banner: 1 }, enemy: { banner: 1 } } }));
  const before = g.lakeGrid.filter(x => x === 1).length;
  const added = Run.digSiteShelves(g, 99);
  assert.equal(added.length, Run.DIG_SITE.shelves);
  assert.equal(g.lakeGrid.filter(x => x === 1).length, before + added.length);
  for (const [r, c] of added) {
    assert.ok(r >= g.deployRows && r < g.rows - g.deployRows);
    assert.ok(!(g.eyes || []).some(([er, ec]) => er === r && ec === c));
  }
  assert.ok(Engine.oneRegion(g, g.lakeGrid));
  // In a descent: the dig site's fight is laid on more shelving and buries four.
  const run = Run.newRun({ start: 'dig', seed: 11 });
  const node = run.map.rows[0][0];
  node.kind = 'fight'; node.digsite = true;
  Run.enterNode(run, node.id); Run.lockLineup(run); Run.beginFight(run);
  assert.ok(run.fight.digsite);
  assert.equal(run.fight.siteShelves.length, Run.DIG_SITE.shelves);
  assert.equal(run.fight.buried.length, Run.DIG_SITE.finds);
});

test('The Dig’s events: the Fallen Gallery pays a find, the Old Trench two more finds in the next fight', () => {
  for (const id of ['fallenGallery', 'oldTrench']) {
    const E = C.EVENTS.find(e => e.id === id);
    assert.ok(E.when(Run.newRun({ start: 'dig', seed: 1 })) && !E.when(Run.newRun({ start: 'grandarmy', seed: 1 })), id);
  }
  const run = Run.newRun({ start: 'dig', seed: 21 });
  run.pending = { id: 'fallenGallery', outcome: null }; run.screen = 'event';
  const s0 = run.sanity;
  assert.ok(Run.eventChoose(run, 0));
  assert.equal(run.sanity, s0 - 4);
  assert.equal(run.catalogQueue.length, 1);
  assert.equal(run.catalogQueue[0].options.length, 2);
  const t = Run.newRun({ start: 'dig', seed: 21 });
  t.pending = { id: 'oldTrench', outcome: null }; t.screen = 'event'; t.silver = 50;
  assert.ok(Run.eventChoose(t, 0));
  assert.equal(t.extraFinds, 2);
  assert.equal(t.silver, 30);
  const node = t.map.rows[0][0];
  node.kind = 'fight'; delete node.digsite;
  t.pending = null; t.screen = 'map';
  Run.enterNode(t, node.id); Run.lockLineup(t); Run.beginFight(t);
  assert.equal(t.fight.buried.length, 4, 'the doctrine’s two and the trench’s two');
  assert.equal(t.extraFinds, undefined, 'spent by the fight');
});

/* ---------- The Watch ---------- */
test('The strongroom: the Lullaby between two shown traps of its side is not taken; the attacker falls, and the horrors know it', () => {
  // Your Lullaby on the back row, a trap on each side of it; a horror's 6 strikes it from the front.
  const lay = [['banner', 5, 3], ['mine', 5, 2], ['mine', 5, 4], ['runner', 4, 0]], foe = [['colonel', 4, 3], ['banner', 0, 5], ['runner', 0, 0]];
  const mk = (mods, shownTraps) => {
    const s = setup(lay, foe, { player: mods });
    for (const id of shownTraps) { const p = byId(s, id); p.revealed = true; p.seen = 'fight'; }
    s.turn = 'enemy';
    return s;
  };
  const room = mk({ strongroom: true }, ['p1', 'p2']);
  assert.equal(Engine.fightOpts(room, 'e0', 'p0').defStrongroom, true);
  assert.equal(Engine.outcome('colonel', 'banner', Engine.fightOpts(room, 'e0', 'p0')), 'defender');
  // The horrors' estimate: the flag is the engine's, read from their own view.
  const vE = Engine.viewFor(room, 'enemy');
  assert.equal(AI.fightFlags(vE, vE.pieces.find(p => p.id === 'e0'), vE.pieces.find(p => p.id === 'p0'), {}) & 8, 8);
  const ev = Engine.applyMove(room, { pieceId: 'e0', r: 5, c: 3 });
  assert.equal(ev.attack.result, 'defender', JSON.stringify(ev.attack));
  assert.ok(!byId(room, 'e0').alive && byId(room, 'p0').alive);
  assert.ok(!room.winner, 'the Lullaby stands');
  // One trap still hidden (or never the doctrine): the attack takes it.
  for (const s of [mk({ strongroom: true }, ['p1']), mk({}, ['p1', 'p2'])]) {
    assert.equal(Engine.fightOpts(s, 'e0', 'p0').defStrongroom, false);
    assert.equal(Engine.outcome('colonel', 'banner', Engine.fightOpts(s, 'e0', 'p0')), 'capture');
  }
  // Only the Lullaby is kept: a shown trap beside another piece of yours does nothing to the clash.
  const other = setup([['runner', 5, 3], ['mine', 5, 2], ['mine', 5, 4], ['banner', 4, 0]], foe, { player: { strongroom: true } });
  for (const id of ['p1', 'p2']) { const p = byId(other, id); p.revealed = true; p.seen = 'fight'; }
  assert.equal(Engine.outcome('colonel', 'runner', Engine.fightOpts(other, 'e0', 'p0')), 'attacker');
  // A 3 that clears one of the two opens the strongroom.
  const sap = mk({ strongroom: true }, ['p1', 'p2']);
  sap.pieces.push(Object.assign(piece('e9', 'enemy', 'sapper', 4, 2), {}));
  sap.armies.enemy.sapper = 1;
  Engine.applyMove(sap, { pieceId: 'e9', r: 5, c: 2 });
  assert.ok(!byId(sap, 'p1').alive);
  assert.equal(Engine.fightOpts(sap, 'e0', 'p0').defStrongroom, false);
  assert.ok(C.STARTS.watch.mods.strongroom);
});

test('The Watch’s cache: each 6 salvage held as a fight begins lays a hidden Bell Snare for that fight, and the salvage is kept', () => {
  const fight = parts => {
    const run = Run.newRun({ start: 'watch', seed: 31 });
    run.trapParts = parts;
    const node = run.map.rows[0][0];
    node.kind = 'fight'; delete node.digsite;
    Run.enterNode(run, node.id); Run.lockLineup(run);
    const res = Run.beginFight(run);
    return { run, res, g: run.fight.game };
  };
  const none = fight(5);
  assert.equal(none.g.pieces.filter(p => /^pcache/.test(p.id)).length, 0);
  const two = fight(13);
  const laid = two.g.pieces.filter(p => /^pcache/.test(p.id));
  assert.equal(laid.length, 2);
  for (const p of laid) {
    assert.equal(p.type, 'mine');
    assert.deepEqual(p.quirks, ['bellSnare']);
    assert.ok(p.temp && p.alive && !p.revealed);
    assert.ok(p.r >= two.g.rows - two.g.deployRows, 'on your setup rows');
  }
  assert.equal(two.run.trapParts, 13, 'the salvage is kept');
  assert.ok(two.res.fired.some(e => e.rule === 'cache' && e.data.n === 2));
  assert.equal(two.g.armies.player.mine, two.g.pieces.filter(p => p.owner === 'player' && p.type === 'mine').length, 'the army counts it');
  // Another expedition holding salvage lays nothing.
  const ga = Run.newRun({ start: 'grandarmy', seed: 31 });
  ga.trapParts = 12;
  const n = ga.map.rows[0][0]; n.kind = 'fight';
  Run.enterNode(ga, n.id); Run.lockLineup(ga); Run.beginFight(ga);
  assert.equal(ga.fight.game.pieces.filter(p => /^pcache/.test(p.id)).length, 0);
  assert.equal(C.STARTS.watch.run.cache, 6);
});

/* ---------- The Kennel ---------- */
test('Scent: as the fight begins, each dog on your front row learns how many traps the horrors set up in its file', () => {
  const pack = ['warlord', 'runner', 'martyr'];
  // Dogs on the front row (row 4) in files a, c and f; a 4 (no dog) in file d; a dog on the back row in file b.
  const lay = [['runner', 4, 0], ['runner', 4, 2], ['major', 4, 3], ['warlord', 4, 5], ['martyr', 5, 1], ['banner', 5, 5]];
  const foe = [['mine', 1, 0], ['mine', 0, 0], ['captain', 0, 2], ['mine', 1, 2], ['mine', 1, 3], ['banner', 0, 5], ['runner', 1, 5], ['mine', 0, 1]];
  const s = setup(lay, foe, { player: { pack, scent: true } });
  const ev = { fired: [], reveals: [], notes: [] };
  Engine.startBattle(s, ev);
  const e = ev.fired.find(x => x.rule === 'scent');
  assert.ok(e, JSON.stringify(ev.fired.map(x => x.rule)));
  assert.deepEqual(e.data.files, [{ c: 0, n: 2, k: 2 }, { c: 2, n: 1, k: 2 }, { c: 5, n: 0, k: 2 }]);
  assert.deepEqual(e.ids.slice().sort(), ['p0', 'p1', 'p3']);
  const zs = s.zones.player.filter(z => z.why === 'scent');
  assert.equal(zs.length, 3);
  assert.deepEqual(zs.map(z => [z.ids.slice().sort(), z.type, z.n]), [[['e0', 'e1'], 'mine', 2], [['e2', 'e3'], 'mine', 1], [['e5', 'e6'], 'mine', 0]]);
  assert.match(C.zoneLine('enemy', zs[2]), /^Scent: none of these 2 is/);
  assert.match(C.FIRED.scent(e, 'player', s), /two traps in file a, one trap in file c, no trap in file f/);
  // The pencil marks: both horrors in file a are traps, neither in file f is.
  const D = require('../js/deduce.js');
  const v = Engine.viewFor(s, 'player'), b = D.ofView(v), at = id => D.distOf(b, v.pieces.find(p => p.id === id));
  assert.equal(at('e0').mine, 1);
  assert.equal(at('e1').mine, 1);
  assert.ok(!at('e5').mine && !at('e6').mine, JSON.stringify(at('e5')));
  // Yours alone; never without the doctrine.
  assert.ok(Engine.firedFor(ev, 'player').some(x => x.rule === 'scent'));
  assert.ok(!Engine.firedFor(ev, 'enemy').some(x => x.rule === 'scent'));
  const none = setup(lay, foe, { player: { pack } });
  const ev2 = { fired: [], reveals: [], notes: [] };
  Engine.startBattle(none, ev2);
  assert.ok(!ev2.fired.some(x => x.rule === 'scent'));
  assert.ok(C.STARTS.kennel.mods.scent && !C.STARTS.kennel.mods.underdogs, 'Scent took Underdogs’ place');
});

test('The Kennel’s events: the Whelping Box pays two Terriers, the Rat-Pit two more at the next litter', () => {
  for (const id of ['whelpingBox', 'ratPit']) {
    const E = C.EVENTS.find(e => e.id === id);
    assert.ok(E.when(Run.newRun({ start: 'kennel', seed: 1 })) && !E.when(Run.newRun({ start: 'dig', seed: 1 })), id);
  }
  const run = Run.newRun({ start: 'kennel', seed: 41 });
  run.pending = { id: 'whelpingBox', outcome: null }; run.screen = 'event';
  const s0 = run.sanity, n0 = run.army.filter(u => u.type === 'runner').length;
  assert.ok(Run.eventChoose(run, 0));
  assert.equal(run.sanity, s0 - 6);
  const pups = run.army.filter(u => u.type === 'runner');
  assert.equal(pups.length, n0 + 2);
  assert.ok(pups.slice(-2).every(u => u.quirks.length >= 1), 'runts: each brings an ability');
  // The Rat-Pit: the next stair's litter is two larger, then the bonus is spent.
  const t = Run.newRun({ start: 'kennel', seed: 41 });
  t.pending = { id: 'ratPit', outcome: null }; t.screen = 'event';
  assert.ok(Run.eventChoose(t, 0));
  assert.equal(t.litterBonus, 2);
})

/* ---------- The Works ---------- */
test('Steam for every action: an engine that waits builds a steam for each action its side took that turn', () => {
  const lay = [['captain', 4, 3], ['runner', 5, 0], ['runner', 5, 2], ['banner', 5, 5]], foe = [['runner', 0, 0], ['runner', 0, 2], ['banner', 0, 5]];
  const turn = flag => {
    const s = setup(lay, foe, { player: Object.assign({ engines: ['captain'], steam: true }, flag ? { xf_steamActs: true } : {}) }, { coord: true });
    Engine.applyMove(s, { pieceId: 'p1', r: 4, c: 0 });
    Engine.applyMove(s, { pieceId: 'p2', r: 4, c: 2 });
    assert.equal(s.turn, 'enemy');
    return byId(s, 'p0').steam;
  };
  assert.equal(turn(false), 1, 'one a turn, as before');
  assert.equal(turn(true), 2, 'two actions, two steam');
  // A standard rule: every descent of the Works holds it.
  assert.ok(Engine.standardFlags().indexOf('steamActs') >= 0);
  assert.ok(Run.newRun({ start: 'works', seed: 1 }).flags.steamActs);
});

test('Possession: at the Workshop a machine takes a mutation, chosen by the dark, for 3 parts and 6 sanity', () => {
  const run = Run.newRun({ start: 'works', seed: 51 });
  run.screen = 'camp'; run.parts = 10;
  const machines = C.STARTS.works.machines;
  const m = run.army.find(u => machines.includes(u.type) && INFO[u.type].mover);
  const flesh = run.army.find(u => !machines.includes(u.type) && INFO[u.type].mover);
  assert.ok(m && flesh);
  assert.ok(Run.fittingsFor(run).possession);
  assert.equal(Run.fitWhy(run, flesh.uid, 'possession'), 'Only a machine; flesh is taken other ways.');
  // No flesh mutation fits a machine any other way.
  assert.ok(!Object.keys(C.MUTATIONS).some(id => C.MUTATIONS[id].flesh && C.mutationFits(id, m.type, 'works', m.quirks)));
  const s0 = run.sanity;
  assert.equal(Run.fitWhy(run, m.uid, 'possession'), null);
  const t = Run.fit(run, m.uid, 'possession');
  assert.ok(t && /Something from below/.test(t), t);
  assert.equal(run.parts, 7);
  assert.equal(run.sanity, s0 - Run.POSSESSION_SANITY);
  const got = m.quirks.filter(q => C.MUTATIONS[q]);
  assert.equal(got.length, 1);
  // Never one it holds; refused when the sanity would be gone.
  run.sanity = Run.POSSESSION_SANITY;
  assert.match(Run.fitWhy(run, m.uid, 'possession'), /more than 6 sanity/);
  // Another expedition has no Workshop.
  const ga = Run.newRun({ start: 'grandarmy', seed: 51 }); ga.screen = 'camp'; ga.parts = 10;
  assert.equal(Run.fitWhy(ga, ga.army[0].uid, 'possession'), 'Only the Works fits its pieces.');
});
