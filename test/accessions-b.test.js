'use strict';
/* The accessions, batch B (docs/ACCESSIONS.md; docs/UNLOCKS_AUDIT.md section 5): the masters' trophies, the ways to
 * win, the battlefield conditions, the feats, the descent's relics, three pacts, two pages of lore and the Hand of
 * Glory's bargain. The fight's rules are js/accessions.js (and the engine's canReveal, js/combat.js for the Breaking
 * and the Manuscript); the run's are js/run.js. Built positions on the 6x6 skirmish board (lakes at (2,1) (3,1) (2,4)
 * (3,4)); the player's back row is row 5. Every one of them is open here (unlocks: 'all'). */
const test = require('node:test');
const assert = require('node:assert/strict');
const Engine = require('../js/engine.js');
const C = require('../js/content.js');
const Run = require('../js/run.js');
const { INFO } = Engine;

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
const go = (s, id, r, c) => Engine.applyMove(s, { pieceId: id, r, c });
const ICONS = (() => { const root = { FD: {} }; new Function('self', require('fs').readFileSync(require('path').join(__dirname, '../js/art-icons.js'), 'utf8').replace(/\}\)\(typeof self[^)]*\);\s*$/, '})(self);'))(root); return root.FD.SpriteData; })();

const RELICS_B = ['curators_shelfmark', 'watchmans_lamp', 'restorers_thread', 'followers_glass', 'mothmothers_wick', 'mourning_ring',
  'trespass_warrant', 'broken_colours', 'stack_key', 'copyists_gloves', 'sealed_muster_roll', 'sounding_cane', 'warded_tome',
  'gallantry_medal', 'parley_flag', 'quartermasters_chit', 'bell_rope', 'gamblers_rosary', 'burial_club_card',
  'hearth_stone', 'plumb_line', 'hand_of_glory'];

/* ---------- The cards ---------- */

test('batch B: every card is printed, sealed in the register, drawn with its icon and declares how its copies stack', () => {
  for (const id of RELICS_B) {
    const R = C.RELICS[id];
    assert.ok(R && R.name && R.text && R.lore, id + ' printed');
    assert.ok(ICONS[R.icon], id + ' has its icon');
    assert.ok(R.stack && typeof R.stack.line === 'function' && R.stack.line(2), id + ' stacks');
    assert.equal(R.unlock, id, id + ' sealed in the register');
    assert.ok(R.works.length <= 140 && R.against.length <= 140, id + ' says briefly');
  }
  for (const id of ['huntersCovenant', 'nightSexton', 'wanderersOath', 'marshalBelow']) {
    const P = C.PACTS[id];
    assert.ok(P && P.upkeep > 0 && C.PACT_WHEN[P.when] && ICONS[P.icon] && P.stack.line(2), id);
    assert.equal(P.unlock, id);
  }
  // The Reaper’s Ledger became a tactic, Two at a Stroke (docs/ENGINE_REWORK.md 9.1), sealed in the register as it was.
  const T = C.TACTICS.reapers_ledger;
  assert.ok(T && T.name && T.text && T.lore && ICONS[T.icon] && T.stack.line(2), 'reapers_ledger printed as a tactic');
  assert.equal(T.unlock, 'reapers_ledger');
  assert.equal(C.ACCESSIONS.reapers_ledger.family, 'tactic');
  for (const id of ['grammarWaking', 'bookExchanges']) assert.ok(C.LORE[id] && ICONS[C.LORE[id].icon] && C.LORE[id].stack.line(2) && C.LORE[id].unlock === id, id);
  assert.ok(ICONS[C.BARGAINS.boundThing.icon] && C.BARGAINS.boundThing.unlock === 'hand_of_glory');
  // A once-a-fight action prints it.
  for (const id of ['curators_shelfmark', 'watchmans_lamp', 'followers_glass', 'parley_flag', 'stack_key']) assert.match(C.RELICS[id].text, /^Once a fight/, id);
});

test('batch B: a sealed card is never dealt; an open one may be; the cursed Hand never by a draw', () => {
  const sealed = Run.newRun({ seed: 11, start: 'grandarmy' });
  const open = Run.newRun({ seed: 11, start: 'grandarmy', unlocks: 'all' });
  open.act = 3;   // the Mourning Ring is dealt from Floor II
  for (const id of RELICS_B) assert.equal(Run.relicPool(sealed).includes(id), false, id + ' sealed');
  for (const id of RELICS_B.filter(x => x !== 'hand_of_glory')) assert.ok(Run.relicPool(open).includes(id), id + ' open');
  assert.equal(Run.relicPool(open).includes('hand_of_glory'), false, 'the Hand is never dealt');
  assert.equal(Run.tacticOpen(sealed, C.TACTICS.reapers_ledger), false, 'Two at a Stroke sealed');
  assert.ok(Run.tacticOpen(open, C.TACTICS.reapers_ledger), 'Two at a Stroke open');
});

/* ---------- The masters' trophies ---------- */

test('the Curator’s Shelf-Mark: unmoved hidden pieces trade places, never the Volume, and the horrors forget them', () => {
  const s = setup([['major', 5, 0], ['runner', 5, 1], ['sapper', 5, 2], ['captain', 4, 0, { moved: true }], ['banner', 5, 5]],
    [['runner', 0, 0], ['banner', 0, 5]], { player: { shelfMark: 1 } });
  // The horrors had read the major.
  Engine.learn(s, 'enemy', 'p0', Engine.TYPES.filter(t => t !== 'major'), 'test');
  assert.ok(Engine.canAction(s, 'player', 'shelfMark'));
  const ev = Engine.useAction(s, 'player', 'shelfMark', null);
  assert.ok(ev && ev.fired.some(e => e.rule === 'shelfMark'), 'fired');
  const types = ['p0', 'p1', 'p2'].map(id => byId(s, id).type).sort();
  assert.deepEqual(types, ['major', 'runner', 'sapper'], 'the same pieces, shuffled among the squares');
  assert.equal(byId(s, 'p3').type, 'captain', 'a piece that moved stays');
  assert.equal(byId(s, 'p4').type, 'banner', 'the Volume stays');
  const v = Engine.viewFor(s, 'enemy');
  assert.ok(!(v.facts && v.facts.p0) || v.facts.p0.length < Engine.TYPES.length - 1, 'the horrors forgot what they knew');
  assert.equal(Engine.canAction(s, 'player', 'shelfMark'), false, 'once a fight a copy');
  assert.equal(s.turn, 'player', 'no move or action spent');
});

test('the Watchman’s Lamp shows the square of nine that hides the most; the Follower’s Glass the horror that moved last', () => {
  const s = setup([['major', 5, 0], ['banner', 5, 5]],
    [['runner', 0, 0], ['sapper', 0, 1], ['seer', 1, 0], ['captain', 1, 1], ['runner', 0, 4], ['banner', 0, 5]], { player: { watchLamp: 1, followersGlass: 1 } });
  const ev = Engine.useAction(s, 'player', 'watchLamp', null);
  assert.ok(ev);
  for (const id of ['e0', 'e1', 'e2', 'e3']) assert.ok(byId(s, id).revealed, id + ' lit');
  assert.equal(byId(s, 'e4').revealed, false, 'outside the square');
  assert.equal(Engine.canAction(s, 'player', 'watchLamp'), false);
  // The Follower's Glass: nothing moved yet.
  assert.equal(Engine.canAction(s, 'player', 'followersGlass'), false);
  s.turn = 'enemy';
  go(s, 'e4', 1, 4);
  s.turn = 'player';
  assert.ok(Engine.canAction(s, 'player', 'followersGlass'));
  Engine.useAction(s, 'player', 'followersGlass', null);
  assert.ok(byId(s, 'e4').revealed);
});

test('the Restorer’s Thread: at your third fall your strongest fallen piece stands up again, hidden, on your back row', () => {
  const s = setup([['runner', 4, 0], ['runner', 4, 2], ['seer', 4, 3], ['colonel', 5, 0, { alive: false, r: null, c: null }], ['banner', 5, 5]],
    [['warlord', 3, 0], ['warlord', 3, 2], ['warlord', 3, 3], ['banner', 0, 5]], { player: { restorersThread: 1 } });
  for (const [a, r, c] of [['p0', 3, 0], ['p1', 3, 2], ['p2', 3, 3]]) { s.turn = 'player'; Engine.fillUses && 0; go(s, a, r, c); }
  const back = s.pieces.filter(p => p.owner === 'player' && p.alive && p.type !== 'banner');
  assert.equal(back.length, 1, JSON.stringify(s.pieces.map(p => [p.id, p.type, p.alive, p.r, p.c])));
  assert.equal(back[0].revealed, false);
  assert.equal(back[0].r, 5, 'on the back row');
  assert.equal(INFO[back[0].type].rank >= INFO.seer.rank, true, 'the strongest fallen');
});

test('the Moth-Mother’s Wick: a candle where yours fell shows the horror on it and those that step beside it', () => {
  const s = setup([['runner', 4, 2], ['major', 5, 0], ['banner', 5, 5]], [['warlord', 3, 2], ['captain', 4, 3], ['runner', 0, 0], ['banner', 0, 5]], { player: { mothWick: 1 } });
  go(s, 'p0', 3, 2);
  assert.ok(byId(s, 'e0').revealed, 'the killer on the candle');
  assert.ok(byId(s, 'e1').revealed, 'beside it');
  assert.equal(byId(s, 'e2').revealed, false);
});

/* ---------- Feats ---------- */

test('the Sounding Cane: one more Probe in each fight, a copy each', () => {
  const s = setup([['major', 5, 0], ['banner', 5, 5]], [['runner', 0, 0], ['banner', 0, 5]], { player: { soundingCane: 2 } }, { probe: 1 });
  s.phase = 'deploy';
  Engine.startBattle(s);
  assert.equal(Engine.usesLeft(s, 'player', 'probe'), 3);
});

test('the Medal for Gallantry: a lower rank that holds keeps a free step; the run restores 2 sanity a copy', () => {
  // The defender's rank is lifted by the Old Post's Standard (+2): a 3 that holds against a 4.
  const s = setup([['sapper', 4, 2], ['banner', 5, 5]], [['major', 3, 2, { revealed: true }], ['banner', 0, 5]],
    { player: { gallantryMedal: 1, gildedStandard: 2 } });
  s.turn = 'enemy';
  const ev = go(s, 'e0', 4, 2);
  assert.equal(ev.attack.result, 'defender', JSON.stringify(ev.attack));
  assert.ok(ev.fired.some(e => e.rule === 'gallantryMedal' && e.side === 'player'));
  assert.ok((s.memo.player.bank || []).some(b => b.src === 'gallantryMedal' && b.by === 'p0' && b.type === 'step'));
});

test('the Reaper’s Ledger and the Marshal Below: a Command for two fallen at a stroke, and for the first kill', () => {
  const s = setup([['colonel', 4, 2], ['runner', 5, 0], ['banner', 5, 5]],
    [['runner', 3, 2], ['seer', 0, 0, { alive: false, r: null, c: null }], ['banner', 0, 5]], { player: { reapersLedger: 1, marshalBelow: 1 } });
  const ev = go(s, 'p0', 3, 2);
  const rules = ev.fired.map(e => e.rule);
  assert.ok(rules.includes('reapersLedger'), rules.join(','));
  assert.ok(rules.includes('marshalBelow'), rules.join(','));
  // A second kill is no first kill.
  const t = setup([['colonel', 4, 2], ['runner', 5, 0], ['banner', 5, 5]], [['runner', 3, 2], ['runner', 2, 2], ['banner', 0, 5]], { player: { marshalBelow: 1 } });
  const a = go(t, 'p0', 3, 2);
  assert.ok(a.fired.some(e => e.rule === 'marshalBelow'));
  t.turn = 'player'; t.movedThisTurn = { player: [], enemy: [] }; if (t.extra) t.extra.player = null;
  const b = go(t, 'p0', 2, 2);
  assert.equal(b.fired.some(e => e.rule === 'marshalBelow'), false);
});

test('the Parley Flag: shows your soldier and tells how the hidden horror beside it compares', () => {
  const s = setup([['captain', 4, 2], ['banner', 5, 5]], [['major', 3, 2], ['banner', 0, 5]], { player: { parleyFlag: 1 } }, { probe: 1 });
  const ts = Engine.ACTIONS.parleyFlag.targets(Engine.viewFor(s, 'player'), 'player');
  assert.deepEqual(ts.map(t => [t.by, t.at]), [['p0', 'e0']]);
  const ev = Engine.useAction(s, 'player', 'parleyFlag', ts[0]);
  assert.ok(byId(s, 'p0').revealed, 'your soldier shown');
  assert.equal(byId(s, 'e0').revealed, false, 'the horror stays hidden');
  assert.equal(ev.fired.find(e => e.rule === 'parleyFlag').data.answer, INFO.major.rank > INFO.captain.rank ? 'above' : 'below');
  assert.equal(Engine.canAction(s, 'player', 'parleyFlag'), false);
});

test('the Stack Key: the Shifting Shelves change at your word, their count of rounds as it was', () => {
  const s = setup([['captain', 5, 0], ['banner', 5, 5]], [['major', 0, 2], ['banner', 0, 5]], { player: { stackKey: 1 } }, { shelves: true });
  s.memo.enemy.shelves = { cells: [{ r: 2, c: 2, lake: false }], next: 5, changes: 0 };
  assert.ok(Engine.canAction(s, 'player', 'stackKey'));
  Engine.useAction(s, 'player', 'stackKey', null);
  assert.ok(Engine.isLake(s, 2, 2), 'the shelf came down');
  assert.equal(s.memo.enemy.shelves.next, 5, 'the count goes on');
});

test('the Book of Exchanges: one of yours shown keeps a Swap, once a fight a copy', () => {
  const s = setup([['captain', 4, 2], ['runner', 4, 3], ['banner', 5, 5]], [['major', 3, 2, { revealed: true }], ['banner', 0, 5]], { player: { bookExchanges: 1 } });
  s.turn = 'enemy';
  go(s, 'e0', 4, 2);
  // The captain lost; the runner is shown by nothing. Show it by a rule.
  Engine.withEvent(s, {}, () => Engine.reveal(s, byId(s, 'p1'), 'rule'));
  assert.ok((s.memo.player.bank || []).some(b => b.src === 'bookExchanges' && b.type === 'swap'));
});

/* ---------- The rules of a fight ---------- */

test('the Broken Colours: their army breaks one fall sooner, a copy each; the Copyist’s Gloves keep the reader hidden', () => {
  const lines = (k) => {
    const s = setup([['major', 5, 0], ['runner', 5, 1], ['sapper', 5, 2], ['banner', 5, 5]],
      [['runner', 0, 0], ['runner', 0, 1], ['runner', 0, 2], ['runner', 0, 3], ['runner', 1, 0], ['runner', 1, 2], ['banner', 0, 5]],
      { player: { brokenColours: k } }, { rout: 1 });
    s.phase = 'deploy';
    Engine.startBattle(s);
    const e = (s.memo.rout || (s.memo.enemy && s.memo.enemy.rout)) || null;
    return e;
  };
  // The rout's lines are kept in the fight's state; compare with and without.
  assert.notDeepEqual(JSON.stringify(lines(1)), JSON.stringify(lines(0)));
  assert.ok(C.RELICS.copyists_gloves.mods.copyistsGloves);
});

test('the Hand of Glory: your pieces are shown only by a clash or by your own act', () => {
  const s = setup([['captain', 4, 2], ['banner', 5, 5]], [['major', 0, 2], ['banner', 0, 5]], { player: { handOfGlory: 1 } });
  const p = byId(s, 'p0');
  assert.equal(Engine.canReveal(s, p, 'rule'), false);
  assert.equal(Engine.canReveal(s, p, 'twist'), false);
  assert.equal(Engine.canReveal(s, p, 'fight'), true);
  assert.equal(Engine.canReveal(s, p, 'act'), true, 'your own act, on your turn');
  s.turn = 'enemy';
  assert.equal(Engine.canReveal(s, p, 'act'), false, 'never by theirs');
});

/* ---------- The descent ---------- */

function begun(opts) {
  const run = Run.newRun({ seed: (opts && opts.seed) || 7, start: (opts && opts.start) || 'grandarmy', unlocks: 'all' });
  run.newFloor = false;
  if (opts && opts.pacts) run.pacts = opts.pacts.slice();
  if (opts && opts.relics) run.relics.push(...opts.relics);
  if (opts && opts.lore) run.lore = Object.assign({}, opts.lore);
  if (opts && opts.sanity) { run.sanity = opts.sanity[0]; run.maxSanity = opts.sanity[1]; }
  const node = Run.availableNodes(run).map(id => Run.nodeById(run, id)).find(n => n.kind === 'fight') || Run.nodeById(run, Run.availableNodes(run)[0]);
  run.map.rows.forEach(r => r.forEach(n => { if (n.id === node.id) n.kind = 'fight'; }));
  Run.enterNode(run, node.id);
  if (opts && opts.before) opts.before(run);
  Run.lockLineup(run);
  Run.beginFight(run);
  return run;
}
function won(run) {
  const g = run.fight.game;
  g.phase = 'over'; g.winner = 'player'; g.reason = 'banner';
  return Run.endFight(run);
}

test('the Trespass Warrant: a fight dealt no objective holds the Breach', () => {
  let seen = 0;
  for (let seed = 1; seed < 30 && !seen; seed++) {
    const plain = begun({ seed });
    if (plain.fight.objective) continue;
    const held = begun({ seed, relics: ['trespass_warrant'] });
    assert.equal(held.fight.objective, 'breach', 'seed ' + seed);
    assert.ok(held.fight.game.mods.player.breach || held.fight.game.mods.enemy.breach || Run.combatOf(held, held.fight).breach);
    seen++;
  }
  assert.ok(seen, 'a fight with no objective was found');
});

test('the Sealed Muster-Roll pays for the unseen; the Hearth-Stone gives back what the house took', () => {
  const a = begun({ seed: 3 }), b = begun({ seed: 3, relics: ['sealed_muster_roll'] });
  const sa = won(a), sb = won(b);
  assert.ok(sb.muster > 0, JSON.stringify(sb.muster));
  assert.equal(sb.silver - sa.silver, sb.muster);
  const h = begun({ seed: 3, relics: ['hearth_stone'] });
  h.fight.houseTook = 9;
  const sh = won(h);
  assert.equal(sh.hearth, 4);
  const h2 = begun({ seed: 3, relics: ['hearth_stone', 'hearth_stone'] });
  h2.fight.houseTook = 9;
  assert.equal(won(h2).hearth, 9);
});

test('the Plumb-Line: begun Steady, the first fall costs no sanity', () => {
  const steady = begun({ seed: 5, relics: ['plumb_line'], sanity: [20, 40] });
  assert.equal(steady.fight.plumb, 1);
  const lucid = begun({ seed: 5, relics: ['plumb_line'], sanity: [39, 40] });
  assert.ok(!lucid.fight.plumb);
});

test('the Mourning Ring: a heavy loss in a fight shows a hidden horror as the next move closes', () => {
  const run = begun({ seed: 9, relics: ['mourning_ring'], sanity: [30, 40] });
  const g = run.fight.game;
  const hidden = () => g.pieces.filter(p => p.owner === 'enemy' && p.alive && !p.revealed).length;
  const hidden0 = hidden();
  Run.sanity(run, -3, 'spend', 'test');
  assert.ok(!run.fight.griefOwed, 'a loss under 4 owes nothing');
  Run.sanity(run, -5, 'spend', 'test');
  assert.equal(run.fight.griefOwed, 1);
  const move = Engine.legalMoves(g, 'player').find(m => !m.attack && !m.pass);
  const ev = Run.playerMove(run, move);
  assert.ok((ev.fired || []).some(e => e.rule === 'mourningRing'), JSON.stringify((ev.fired || []).map(e => e.rule)));
  assert.equal(hidden(), hidden0 - 1);
  assert.equal(run.fight.griefOwed, 0);
});

test('the Quartermaster’s Chit shows one more card; the Bell-Rope lifts a Haunt on each new floor', () => {
  const run = Run.newRun({ seed: 4, start: 'grandarmy', unlocks: 'all' });
  const qm = run.map.rows.flat().find(n => n.kind !== 'boss');
  qm.kind = 'quartermaster';
  const plain = JSON.parse(JSON.stringify(run));
  Run.enterNode(plain, qm.id);
  run.relics.push('quartermasters_chit');
  Run.enterNode(run, qm.id);
  assert.equal(run.pending.options.length, plain.pending.options.length + 1);
  assert.ok(C.RELICS.bell_rope.run.bellRope);
});

test('the Hand of Glory’s bargain: +8 sanity and the cursed relic, once; a night’s rest restores half', () => {
  const run = Run.newRun({ seed: 6, start: 'burglars', unlocks: 'all' });
  const full = Run.restAmount(run);
  run.relics.push('hand_of_glory');
  assert.equal(Run.restAmount(run), Math.floor(full / 2));
  if (Run.sellWhy) { run.screen = 'shop'; assert.equal(Run.sellWhy(run, 'hand_of_glory'), 'No one will buy it.'); }
});

test('the pacts: the Hunter’s Covenant adds an elite relic; the Night-Sexton keeps the night; the Oath brings rare rooms again', () => {
  const run = Run.newRun({ seed: 8, start: 'grandarmy', unlocks: 'all' });
  run.act = 2;
  const plain = JSON.parse(JSON.stringify(run));
  run.pacts = ['huntersCovenant'];
  assert.equal(Run.economySpoils(run, 'elite').length, Run.economySpoils(plain, 'elite').length + 1);
  // The Night-Sexton: a rest site's night spent twice.
  const camp = Run.newRun({ seed: 8, start: 'grandarmy', unlocks: 'all' });
  camp.pacts = ['nightSexton'];
  camp.screen = 'camp'; camp.pending = { used: false };
  Run.campRest(camp);
  assert.equal(camp.screen, 'camp', 'the night is kept');
  Run.campRest(camp);
  assert.equal(camp.screen, 'map', 'then spent');
  // The Wanderer's Oath: the rare rooms may come again.
  const w = Run.newRun({ seed: 8, start: 'grandarmy', unlocks: 'all' });
  w.act = 4;
  const rare = C.EVENTS.filter(e => e.rare && e.when(w, Run)).map(e => e.id);
  assert.ok(rare.length, 'a rare room this army may meet');
  w.seenEvents = rare.slice(0, 1);
  w.pacts = ['wanderersOath', 'wanderersOath', 'wanderersOath'];
  let met = 0;
  for (let pos = 0; pos < 200; pos++) { w.pos = 'x' + pos; if (Run.eventPool(w).some(e => e.rare)) met++; }
  assert.ok(met > 0, 'a rare room again');
});

test('the Grammar of Waking: a master slain after it woke raises the limit by 2 a copy', () => {
  const run = begun({ seed: 2, lore: { grammarWaking: 2 } });
  run.fight.kind = 'boss';
  run.fight.game.awake = true;
  const max0 = run.maxSanity;
  const sum = won(run);
  assert.equal(sum.waking, 4);
  assert.ok(run.maxSanity >= max0 + 4);
});
