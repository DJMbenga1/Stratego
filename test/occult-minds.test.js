'use strict';
/* The occult overhaul's Milestone 5 (docs/OCCULT_OVERHAUL.md section 7): the pacts as long commitments and the builds of a
 * state of mind. Eleven new pacts (js/content.js PACTS, each with when it pays), two lore pages (the Clear Flame, the Last
 * Thought) and seven relics; the fight's side is js/minds.js, the run's js/run.js. Built positions on the 6x6 skirmish
 * board (lakes at (2,1) (3,1) (2,4) (3,4)); the player's back row is row 5. No flag: every rule here is the game's. */
const test = require('node:test');
const assert = require('node:assert/strict');
const Engine = require('../js/engine.js');
const C = require('../js/content.js');
const Run = require('../js/run.js');
const { INFO } = Engine;

function hand(player, enemy, mods, sanity) {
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
  Object.assign(s.mods.player, mods || {});
  if (sanity) s.sanity = { n: sanity[0], max: sanity[1] };
  Engine.fillUses(s);
  return s;
}
const Q = (...q) => ({ quirks: q });
const go = (s, id, r, c) => Engine.applyMove(s, { pieceId: id, r, c });
const fight = (s, a, d) => Engine.resolve(s, Engine.byId(s, a), Engine.byId(s, d));
const bank = (g, src) => ((g.memo.player && g.memo.player.bank) || []).filter(b => !src || b.src === src);
const LUCID = [36, 40], STEADY = [20, 40], SHAKEN = [5, 40];
const ICONS = (() => { const root = { FD: {} }; new Function('self', require('fs').readFileSync(require('path').join(__dirname, '../js/art-icons.js'), 'utf8').replace(/\}\)\(typeof self[^)]*\);\s*$/, '})(self);'))(root); return root.FD.SpriteData; })();
const PACTS = ['endlessMuster', 'choirBelow', 'fleshCovenant', 'namelessLegion', 'borrowedRegiment', 'hollowThrone', 'debtOfBlood', 'unseenPatron', 'borrowedHourglass', 'circleBelow', 'lastCovenant'];
const RELICS = ['ordered_mind', 'physicians_lantern', 'whispering_dark', 'broken_seal', 'edge_of_madness', 'dark_assembly', 'unquiet_champion'];

// A run in its first fight, begun (the game is the real one, set up by beginFight), with what it holds.
function begun(opts) {
  const run = Run.newRun({ seed: (opts && opts.seed) || 7, start: (opts && opts.start) || 'grandarmy' });
  run.newFloor = false;
  if (opts && opts.pacts) run.pacts = opts.pacts.slice();
  if (opts && opts.relics) run.relics.push(...opts.relics);
  if (opts && opts.lore) run.lore = Object.assign({}, opts.lore);
  if (opts && opts.sanity) { run.sanity = opts.sanity[0]; run.maxSanity = opts.sanity[1]; }
  if (opts && opts.army) opts.army(run);
  const node = Run.availableNodes(run).map(id => Run.nodeById(run, id)).find(n => n.kind === 'fight') || Run.nodeById(run, Run.availableNodes(run)[0]);
  run.map.rows.forEach(r => r.forEach(n => { if (n.id === node.id) n.kind = 'fight'; }));
  Run.enterNode(run, node.id);
  Run.lockLineup(run);
  Run.beginFight(run);
  if (run.fight.game.phase !== 'battle') Run.startFight ? Run.startFight(run) : null;
  return run;
}
// A won fight ended (the roll call pays: no casualties).
function won(run) {
  const g = run.fight.game;
  g.phase = 'over'; g.winner = 'player'; g.reason = 'banner';
  return Run.endFight(run);
}
// A master beaten on Floor I (the map's fourth row is its master).
function masterBeaten(run) {
  run.pos = run.map.rows[2][0].id; Run.enterNode(run, run.map.rows[3][0].id);
  assert.equal(run.fight.kind, 'boss');
  Run.lockLineup(run); Run.beginFight(run);
  return won(run);
}

/* ---------- The catalogue ---------- */

test('every pact prints its upkeep, when it pays and a pixel seal; each declares how copies stack', () => {
  for (const id of Object.keys(C.PACTS)) {
    const P = C.PACTS[id];
    assert.ok(P.name && P.text && P.upkeep > 0, id + ' printed');
    assert.ok(C.PACT_WHEN[P.when], id + ' says when it pays');
    assert.ok(ICONS[P.icon], id + ' has its seal');
    assert.ok(P.stack && typeof P.stack.line === 'function' && P.stack.line(2), id + ' stacks');
  }
  for (const id of PACTS) assert.ok(C.PACTS[id], id + ' is a pact');
  assert.deepEqual(PACTS.map(id => C.PACTS[id].upkeep), [4, 3, 5, 4, 3, 5, 4, 6, 4, 3, 5], 'the brief’s upkeep');
  assert.equal(C.PACTS.debtOfBlood.raise, 3, 'the Debt’s raisings cost 3');
  for (const id of ['hungryShelf', 'longTable', 'borrowedHours']) assert.equal(C.PACTS[id].when, 'fight', id + ' pays from the next fight');
});

test('the Clear Flame and the Last Thought are lore with a limit of 4; the seven relics print, stack and draw', () => {
  for (const id of ['clearFlame', 'lastThought']) {
    const L = C.LORE[id];
    assert.ok(L && L.text && ICONS[L.icon], id + ' printed with its icon');
    assert.equal(L.limit, 4, id + ' costs 4 of the limit');
    assert.ok(L.stack && L.stack.line(2), id + ' stacks');
  }
  for (const id of RELICS) {
    const r = C.RELICS[id];
    assert.ok(r && r.text && ICONS[r.icon], id + ' printed with its icon');
    assert.ok(r.stack && r.stack.line(2), id + ' stacks');
  }
  for (const id of ['whispering_dark', 'broken_seal', 'unquiet_champion']) assert.equal(C.RELICS[id].needs, 'mutations', id + ' waits for the flesh');
  for (const id of ['ordered_mind', 'broken_seal', 'dark_assembly', 'unquiet_champion']) assert.equal(C.RELICS[id].rarity, 'rare', id);
  for (const id of ['physicians_lantern', 'whispering_dark', 'edge_of_madness']) assert.equal(C.RELICS[id].rarity, 'uncommon', id);
});

/* ---------- The minds in the fight (js/minds.js) ---------- */

test('the Hollow Throne: a mutated officer fights a rank higher a copy, in attack and defence; never a 3 or an unmutated officer', () => {
  assert.equal(fight(hand([['major', 4, 2, Q('gills')]], [['colonel', 3, 2], ['seer', 0, 2]], { hollowThrone: 1 }), 'p0', 'e0'), 'both', 'a mutated 4 attacks as a 5');
  assert.equal(fight(hand([['major', 4, 2]], [['colonel', 3, 2], ['seer', 0, 2]], { hollowThrone: 1 }), 'p0', 'e0'), 'defender', 'no mutation, no throne');
  const def = hand([['major', 4, 2, Q('gills')]], [['colonel', 3, 2], ['seer', 0, 2]], { hollowThrone: 1 });
  def.turn = 'enemy';
  assert.equal(fight(def, 'e0', 'p0'), 'both', 'and in defence');
  assert.equal(fight(hand([['major', 4, 2, Q('gills')]], [['captain', 3, 2], ['seer', 0, 2]], { hollowThrone: 2 }), 'p0', 'e0'), 'both', 'two copies, two ranks');
  assert.equal(fight(hand([['sapper', 4, 2, Q('gills')]], [['major', 3, 2], ['seer', 0, 2]], { hollowThrone: 1 }), 'p0', 'e0'), 'defender', 'a 3 is no officer');
});

test('the Broken Seal: while Shaken or Broken, a mutated soldier attacks a rank higher; never Steady, never in defence', () => {
  const at = (sanity, q) => fight(hand([['major', 4, 2, q || Q('gills')]], [['colonel', 3, 2], ['seer', 0, 2]], { brokenSeal: 1 }, sanity), 'p0', 'e0');
  assert.equal(at(SHAKEN), 'both', 'Shaken');
  assert.equal(at([0, 40]), 'both', 'Broken');
  assert.equal(at(STEADY), 'defender', 'Steady');
  assert.equal(at(SHAKEN, Q()), 'defender', 'no mutation');
  const def = hand([['major', 4, 2, Q('gills')]], [['colonel', 3, 2], ['seer', 0, 2]], { brokenSeal: 1 }, SHAKEN);
  def.turn = 'enemy';
  assert.equal(fight(def, 'e0', 'p0'), 'attacker', 'never in defence');
});

test('the Unquiet Champion: while Shaken, three mutations or more defend two ranks higher; never in attack', () => {
  const def = (sanity, q) => { const s = hand([['major', 4, 2, q]], [['colonel', 3, 2], ['seer', 0, 2]], { unquietChampion: 1 }, sanity); s.turn = 'enemy'; return fight(s, 'e0', 'p0'); };
  assert.equal(def(SHAKEN, Q('gills', 'lidless', 'secondHeart')), 'defender', 'a 4 defends as a 6');
  assert.equal(def(SHAKEN, Q('gills', 'lidless')), 'attacker', 'two mutations are not enough');
  assert.equal(def(STEADY, Q('gills', 'lidless', 'secondHeart')), 'attacker', 'Steady');
  assert.equal(fight(hand([['major', 4, 2, Q('gills', 'lidless', 'secondHeart')]], [['colonel', 3, 2], ['seer', 0, 2]], { unquietChampion: 1 }, SHAKEN), 'p0', 'e0'), 'defender', 'never in attack');
});

test('the Ordered Mind: while Lucid, an officer’s first won attack leaves an act for a soldier beside it, once a fight a copy', () => {
  const s = hand([['major', 4, 2], ['sapper', 3, 3], ['runner', 5, 0]], [['runner', 3, 2], ['seer', 0, 2], ['sapper', 1, 3]], { orderedMind: 1 }, LUCID);
  go(s, 'p0', 3, 2);
  const kept = bank(s, 'orderedMind');
  assert.equal(kept.length, 1);
  assert.ok(kept[0].type === 'act' && kept[0].by === 'p1', 'the sapper beside it keeps an act');
  // Once a fight: the next won attack keeps nothing.
  s.turn = 'player'; s.extra.player = null;
  go(s, 'p0', 2, 2);
  s.turn = 'player'; s.extra.player = null;
  assert.equal(bank(s, 'orderedMind').length, 1);
  // Not Lucid, a 3's win, or no friend beside: nothing.
  const steady = hand([['major', 4, 2], ['sapper', 3, 3]], [['runner', 3, 2], ['seer', 0, 2]], { orderedMind: 1 }, STEADY);
  go(steady, 'p0', 3, 2);
  assert.equal(bank(steady, 'orderedMind').length, 0, 'Steady');
  const three = hand([['sapper', 4, 2], ['sapper', 3, 3]], [['runner', 3, 2], ['seer', 0, 2]], { orderedMind: 1 }, LUCID);
  go(three, 'p0', 3, 2);
  assert.equal(bank(three, 'orderedMind').length, 0, 'a 3 is no officer');
  const alone = hand([['major', 4, 2]], [['runner', 3, 2], ['seer', 0, 2]], { orderedMind: 1 }, LUCID);
  go(alone, 'p0', 3, 2);
  assert.equal(bank(alone, 'orderedMind').length, 0, 'no friend beside');
  assert.equal(alone.memo.player.orderedMind || 0, 0, 'and it spends nothing');
});

/* ---------- The fight's start (js/run.js) ---------- */

test('the Borrowed Regiment and the Dark Assembly: one of the Changed for the fight, a 1 to 3 with one mutation; never past the Barracks Door', () => {
  const run = begun({ pacts: ['borrowedRegiment'] });
  const host = run.fight.game.pieces.filter(p => p.temp && /^phost/.test(p.id));
  assert.equal(host.length, 1);
  const p = host[0];
  assert.ok(p.owner === 'player' && p.alive && INFO[p.type].mover && INFO[p.type].rank <= 3);
  assert.equal(p.quirks.length, 1);
  assert.ok(C.MUTATIONS[p.quirks[0]] && p.quirks[0] !== 'lidless');
  assert.ok(!run.army.some(u => u.uid === p.unit), 'never on the roster');
  assert.equal(begun({ pacts: ['borrowedRegiment', 'borrowedRegiment'] }).fight.game.pieces.filter(q => q.temp && /^phost/.test(q.id)).length, 2, 'a copy each');
  assert.equal(begun({ pacts: ['borrowedRegiment'], relics: ['door_closes'] }).fight.game.pieces.filter(q => /^phost/.test(q.id)).length, 0, 'the Barracks Door');
  // The Dark Assembly: under half as the fight begins.
  assert.equal(begun({ relics: ['dark_assembly'], sanity: [15, 40] }).fight.game.pieces.filter(q => /^phost/.test(q.id)).length, 1);
  assert.equal(begun({ relics: ['dark_assembly'], sanity: [25, 40] }).fight.game.pieces.filter(q => /^phost/.test(q.id)).length, 0, 'half or more');
});

test('the Clear Flame: Lucid as the fight begins, each 2 keeps a Recon (one choice); never while Steady', () => {
  const run = begun({ lore: { clearFlame: 1 } });
  const g = run.fight.game, kept = bank(g, 'clearFlame');
  const twos = g.pieces.filter(p => p.owner === 'player' && p.alive && INFO[p.type].mover && INFO[p.type].rank === 2);
  assert.ok(twos.length >= 1);
  assert.equal(kept.length, twos.length);
  assert.ok(kept.every(b => b.type === 'recon' && b.group === kept[0].group));
  assert.equal(bank(begun({ lore: { clearFlame: 1 }, sanity: [20, 40] }).fight.game, 'clearFlame').length, 0, 'Steady');
  // Two copies: one choice group, two choices in it (a counted group: js/revisions.js drop).
  const two = bank(begun({ lore: { clearFlame: 2 } }).fight.game, 'clearFlame');
  assert.equal(two.length, twos.length);
  assert.ok(two.every(b => b.n === 2 && b.group === two[0].group), 'a copy each');
});

test('the Circle Below: your trap nearest the horrors keeps a free step a copy', () => {
  const run = begun({ pacts: ['circleBelow', 'circleBelow'] });
  const g = run.fight.game, kept = bank(g, 'circleBelow');
  assert.equal(kept.length, 1);
  const trap = Engine.byId(g, kept[0].by);
  assert.ok(trap.type === 'mine' && trap.owner === 'player');
  assert.ok(kept[0].type === 'step' && kept[0].free && kept[0].n === 2);
  const traps = g.pieces.filter(p => p.owner === 'player' && p.type === 'mine' && p.alive);
  assert.equal(trap.r, Math.min(...traps.map(p => p.r)), 'the nearest the horrors');
});

test('the Whispering Dark: the first fall under half in a fight, each mutated soldier keeps a move without attacking; never refreshed', () => {
  const mutate = run => { const u = run.army.find(x => x.type === 'major'); u.quirks.push('gills'); };
  const run = begun({ relics: ['whispering_dark'], army: mutate });
  assert.equal(bank(run.fight.game, 'whisperingDark').length, 0, 'over half');
  Run.sanityParts(run, [{ kind: 'loss', src: 'test', n: -(run.sanity - 10) }]);
  const kept = bank(run.fight.game, 'whisperingDark');
  assert.ok(kept.length >= 1 && kept.every(b => b.type === 'move' && b.noAttack));
  assert.ok(kept.every(b => Engine.mutationsOf(Engine.byId(run.fight.game, b.by)) > 0));
  // Healed over half and fallen again: nothing more.
  Run.sanityParts(run, [{ kind: 'recovery', src: 'test', n: 20 }]);
  Run.sanityParts(run, [{ kind: 'loss', src: 'test', n: -20 }]);
  assert.equal(bank(run.fight.game, 'whisperingDark').length, kept.length);
  // Under half as the fight begins.
  assert.ok(bank(begun({ relics: ['whispering_dark'], army: mutate, sanity: [15, 40] }).fight.game, 'whisperingDark').length >= 1);
});

/* ---------- The purse ---------- */

test('the Last Thought: while Shaken, the first payment of your own will in a fight returns 2 of it, never the last 1', () => {
  const run = begun({ lore: { lastThought: 1 } });
  run.sanity = 8;
  Run.sanityParts(run, [{ kind: 'spend', src: 'test', n: -4 }]);
  assert.equal(run.sanity, 6, 'paid 4, 2 back');
  Run.sanityParts(run, [{ kind: 'spend', src: 'test', n: -4 }]);
  assert.equal(run.sanity, 2, 'once a fight');
  const two = begun({ lore: { lastThought: 1 } });
  two.sanity = 8;
  Run.sanityParts(two, [{ kind: 'spend', src: 'test', n: -2 }]);
  assert.equal(two.sanity, 7, 'a payment of 2 still costs 1');
  const steady = begun({ lore: { lastThought: 1 } });
  steady.sanity = 20;
  Run.sanityParts(steady, [{ kind: 'spend', src: 'test', n: -4 }]);
  assert.equal(steady.sanity, 16, 'Steady');
  const toll = begun({ lore: { lastThought: 1 } });
  toll.sanity = 8;
  Run.sanityParts(toll, [{ kind: 'toll', src: 'test', n: -4 }]);
  assert.equal(toll.sanity, 4, 'a toll is not paid of your own will');
});

test('the Debt of Blood: a raising more a copy, after the expedition’s own, for 3 sanity', () => {
  const run = begun({ pacts: ['debtOfBlood'] });
  const g = run.fight.game;
  assert.equal(g.mods.player.raise, 1, 'the Grand Army raises once with the Debt');
  assert.equal(Run.raiseCost(run), 3);
  const order = begun({ start: 'order', pacts: ['debtOfBlood'] });
  const own = order.fight.game.mods.player.raise - 1;
  assert.ok(own >= 1, 'the Order raises of its own');
  assert.equal(order.fight.game.mods.player.raise, own + 1);
  assert.equal(Run.raiseCost(order), 6, 'its own raisings first, at their price');
  order.fight.game.uses.player.raise = 1;
  assert.equal(Run.raiseCost(order), 3, 'the last is the Debt’s');
});

test('a Raise is priced as it is asked: the Order’s own at 6, then the Debt’s at 3', () => {
  const run = begun({ start: 'order', pacts: ['debtOfBlood'] });
  const g = run.fight.game;
  const own = g.mods.player.raise - 1;
  g.uses.player.raise = own + 1;
  // Two soldiers of the Order fall (off the board, as a fall leaves them).
  const fallen = g.pieces.filter(p => p.owner === 'player' && p.alive && INFO[p.type].mover).slice(0, 2);
  for (const p of fallen) { p.alive = false; p.r = -1; p.c = -1; }
  g.turn = 'player';
  const costs = [];
  for (let i = 0; i < own + 1; i++) {
    const before = run.sanity, price = Run.raiseCost(run);
    const out = Run.raise(run);
    assert.ok(out, 'raising ' + (i + 1));
    assert.equal(before - run.sanity, price, 'charged the price it showed');
    costs.push(price);
    g.turn = 'player'; g.extra.player = null;
    if (!g.pieces.some(p => p.owner === 'player' && !p.alive && INFO[p.type].mover)) { const q = g.pieces.find(p => p.owner === 'player' && p.alive && INFO[p.type].mover && !p.temp); q.alive = false; q.r = -1; q.c = -1; }
  }
  assert.equal(costs[costs.length - 1], 3, 'the last is the Debt’s');
  assert.ok(costs.slice(0, -1).every(c => c === 6), 'the Order’s own first');
});

test('the Borrowed Hourglass reads once more a copy; the Hollow Throne arms the fight', () => {
  const book = run => { run.ritebook = ['lateHour']; };
  const base = begun({ army: book }).fight.game.mods.player.rite;
  assert.equal(begun({ army: book, pacts: ['borrowedHourglass', 'borrowedHourglass'] }).fight.game.mods.player.rite, base + 2);
  assert.equal(begun({ pacts: ['hollowThrone'] }).fight.game.mods.player.hollowThrone, 1);
});

test('the Physician’s Lantern pays 2 more with the roll call while Lucid; the Edge of Madness 8 silver for a win under a quarter', () => {
  const plain = won(begun({}));
  const lit = won(begun({ relics: ['physicians_lantern'] }));
  assert.ok(plain.rollCall > 0, 'the roll call pays');
  assert.equal(lit.lantern, 2);
  assert.equal(won(begun({ relics: ['physicians_lantern'], sanity: [20, 40] })).lantern, undefined, 'Steady');
  const edge = won(begun({ relics: ['edge_of_madness', 'edge_of_madness'], sanity: [5, 40] }));
  assert.equal(edge.edge, 16, 'a copy each');
  assert.equal(won(begun({ relics: ['edge_of_madness'], sanity: [20, 40] })).edge, undefined, 'over a quarter');
});

/* ---------- The gifts on the map ---------- */

test('a master beaten: the Endless Muster’s recruits, the Flesh Covenant’s mutation and the Unseen Patron’s relics wait on the map', () => {
  const run = Run.newRun({ seed: 9 });
  run.pacts = ['endlessMuster', 'fleshCovenant', 'unseenPatron'];
  masterBeaten(run);
  const by = src => (run.boons || []).findIndex(b => b.src === src);
  // The Muster: three recruits, one taken.
  let i = by('endlessMuster');
  const ch = Run.boonChoices(run, i);
  assert.ok(ch.kind === 'recruit' && ch.offers.length === 3);
  const n = run.army.length;
  assert.ok(Run.claimBoon(run, i, { i: 0 }));
  assert.equal(run.army.length, n + 1);
  // The Patron: a relic of three.
  i = by('unseenPatron');
  const rel = Run.boonChoices(run, i);
  assert.ok(rel.kind === 'relic' && rel.draft.length >= 1 && rel.draft.every(id => C.RELICS[id]));
  const held = run.relics.length;
  assert.ok(Run.claimBoon(run, i, { id: rel.draft[0] }));
  assert.equal(run.relics.length, held + 1);
  // The Covenant: a mutation, chosen for a soldier, counted as acquired.
  i = by('fleshCovenant');
  const mut = Run.boonChoices(run, i);
  assert.ok(mut.kind === 'notes' && mut.src === 'fleshCovenant' && mut.draft.length >= 1);
  const id = mut.draft[0], u = Run.mutationRecipients(run, id)[0];
  assert.ok(Run.claimBoon(run, i, { id, uid: u.uid }));
  assert.ok(u.quirks.includes(id));
  assert.equal((run.boons || []).length, 0);
});

test('no gift after the last master; none for a pact signed again (pacts give nothing as they are signed)', () => {
  const run = Run.newRun({ seed: 9 });
  run.pacts = ['endlessMuster', 'fleshCovenant', 'unseenPatron'];
  run.act = C.ACTS.length;
  Run.masterBoons(run);
  assert.equal((run.boons || []).length, 0);
  run.act = 1;
  Run.masterBoons(run);
  assert.equal(run.boons.length, 3, 'one a pact');
});

test('a new floor: the Choir Below’s rite and the Last Covenant’s mutation, lent for the floor and never an acquisition', () => {
  const run = Run.newRun({ seed: 3 });
  run.act = 2;
  run.pacts = ['choirBelow', 'lastCovenant'];
  run.screen = 'pact-stair';
  run.pending = { pacts: run.pacts.slice(), broken: [] };
  run.sanity = 30;
  assert.ok(Run.settlePacts(run));
  assert.equal(run.sanity, 30 - 3 - 5, 'the upkeep is paid at the stair');
  const rite = run.boons.findIndex(b => b.src === 'choirBelow'), cov = run.boons.findIndex(b => b.src === 'lastCovenant');
  assert.ok(rite >= 0 && Run.boonChoices(run, rite).kind === 'rite');
  const ch = Run.boonChoices(run, cov);
  assert.ok(ch.kind === 'covenant' && ch.draft.length >= 1);
  const id = ch.draft[0], u = Run.mutationRecipients(run, id)[0];
  const scanned = Run.anatomyScan ? (Run.anatomyScan(run), (run.anatomySeen || []).length) : 0;
  assert.ok(Run.claimBoon(run, cov, { id, uid: u.uid }));
  assert.ok(u.quirks.includes(id) && u.lent.includes(id));
  if (Run.anatomyScan) { Run.anatomyScan(run); assert.equal((run.anatomySeen || []).length, scanned, 'the Notes never count it'); }
  // The next floor takes it back.
  run.act = 3;
  Run.covenantEnds(run);
  assert.ok(!u.quirks.includes(id) && !u.lent);
});

test('an unclaimed Last Covenant lapses with its floor; a broken pact still marks the strongest soldier', () => {
  const run = Run.newRun({ seed: 3 });
  run.act = 2;
  run.pacts = ['lastCovenant', 'choirBelow'];
  run.screen = 'pact-stair';
  run.pending = { pacts: run.pacts.slice(), broken: [] };
  run.sanity = 30;
  Run.breakPact(run, 1);
  assert.ok(Run.settlePacts(run));
  assert.deepEqual(run.pacts, ['lastCovenant']);
  assert.ok(run.army.find(u => u.type === 'warlord').quirks.includes('marked'));
  assert.equal(run.boons.filter(b => b.src === 'choirBelow').length, 0, 'a broken pact gives nothing');
  assert.equal(run.boons.filter(b => b.src === 'lastCovenant').length, 1);
  run.act = 3;
  Run.covenantEnds(run);
  assert.equal(run.boons.filter(b => b.src === 'lastCovenant').length, 0);
});

test('the Nameless Legion: the Changed more often in the Reading Room, and a draft of the Changed one larger a copy', () => {
  const changed = legion => {
    let n = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const run = Run.newRun({ seed });
      run.pacts = Array(legion).fill('namelessLegion');
      const d = Run.readingDraw(run, 'extra', 1);
      if (d && d.kind === 'changed') n++;
    }
    return n;
  };
  assert.ok(changed(2) > changed(0), 'the Changed more often');
  const run = Run.newRun({ seed: 5 });
  const base = Run.readingDraw(run, 'changed', 1).draft.length;
  run.pacts = ['namelessLegion', 'namelessLegion'];
  assert.equal(Run.readingDraw(run, 'changed', 1).draft.length, base + 2);
});

test('a save keeps every gift waiting on the map (a rite draft too) and what the Last Covenant lent', () => {
  const run = Run.newRun({ seed: 9 });
  run.act = 2;
  run.pacts = ['endlessMuster', 'fleshCovenant', 'unseenPatron', 'choirBelow', 'lastCovenant'];
  run.lore = { hereticsGospel: 1 };
  Run.masterBoons(run); Run.floorBoons(run);
  const kinds = run.boons.map(b => b.kind).sort();
  assert.deepEqual(kinds, ['covenant', 'notes', 'recruit', 'relic', 'rite', 'rite']);
  const i = run.boons.findIndex(b => b.kind === 'covenant'), id = Run.boonChoices(run, i).draft[0], u = Run.mutationRecipients(run, id)[0];
  assert.ok(Run.claimBoon(run, i, { id, uid: u.uid }));
  const back = Run.sanitize(JSON.parse(JSON.stringify(run)));
  assert.deepEqual(back.boons.map(b => b.kind).sort(), kinds.filter(k => k !== 'covenant'));
  assert.deepEqual(back.army.find(x => x.uid === u.uid).lent, [id]);
  // Claimed after the load, each still pays.
  for (let k = back.boons.length - 1; k >= 0; k--) {
    const ch = Run.boonChoices(back, k);
    const pick = ch.kind === 'recruit' ? { i: 0 } : ch.kind === 'notes' ? { id: ch.draft[0], uid: Run.mutationRecipients(back, ch.draft[0])[0].uid } : { id: ch.draft[0] };
    assert.ok(Run.claimBoon(back, k, pick), ch.kind);
  }
});
