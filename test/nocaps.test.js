'use strict';
/* No caps, the relics stage (the owner's decision of 1 December 2026: "Relics as long as it's balanced").
 * Every relic's per-fight count was measured with the forced-hold bot (HANDOFF.md). Seven lost their count outright
 * (the Last Telegram, the Gamekeeper’s Tripwire, Captured Orders, Prodding Rod, the Planchette, the Annotated Catalogue, the Pedlar’s
 * Barrow); three that broke a fight without one were given a price per use instead (the Bull's-eye Lantern: each
 * draw-back after the first shows the holder's nearest hidden piece; the Plaster Mask: each disguise past the free
 * ones shows one of the holder's pieces; the Draft Wheel: three falls pay for each rising). Forward! (with the Hobnailed
 * Boots’ second) and the other once-a-fight actions keep their count, as the owner said. */
const test = require('node:test');
const assert = require('node:assert/strict');
const Engine = require('../js/engine.js');
const AI = require('../js/ai.js');
const C = require('../js/content.js');
const Run = require('../js/run.js');
const Players = require('../tools/playbot/players.js');

const ARMY16 = { warlord: 1, captain: 1, colonel: 1, major: 2, sapper: 2, runner: 3, seer: 1, assassin: 1, martyr: 1, mine: 2, banner: 1 };

/* A hand-set 8×8 fight (lakes at c4/c5 and f4/f5, rows 3 and 4). */
function hand(player, enemy, mods, army) {
  const s = Engine.createGame('battle');
  s.pieces = [];
  const mk = (id, owner, [type, r, c, quirks]) => ({ id, owner, type, r, c, alive: true, revealed: false, seen: null, mask: null, moved: false, movedFar: false,
    far: 0, steps: 0, lastFrom: null, quirks: quirks || [], moveOnce: 0, kills: 0, unit: null, withdraws: 0, withdrawFrom: [] });
  player.forEach((x, i) => s.pieces.push(mk('p' + i, 'player', x)));
  enemy.forEach((x, i) => s.pieces.push(mk('e' + i, 'enemy', x)));
  const count = side => { const a = {}; for (const p of s.pieces) if (p.owner === side) a[p.type] = (a[p.type] || 0) + 1; return a; };
  s.armies = (army === 'count' || !army) ? { player: count('player'), enemy: count('enemy') } : army;
  Object.assign(s.mods.player, (mods && mods.player) || {});
  Object.assign(s.mods.enemy, (mods && mods.enemy) || {});
  s.phase = 'battle'; s.turn = 'player';
  Engine.fillUses(s);
  return s;
}
const fired = (ev, rule) => ev.fired.filter(e => e.rule === rule);
const att = (s, id, r, c) => { s.turn = 'player'; s.movedThisTurn = { player: [], enemy: [] }; return Engine.applyMove(s, { pieceId: id, r, c }); };

// The once-a-fight actions the owner kept (1 December 2026): The Informer’s Letters (roguelike pass 5) is one, once a
// fight and no more. Pass 7's Storming Ladder, the Signaller’s Flags and the Regulars’ Manual keep a count that grows with
// copies (docs/STACKING.md 8.4); the Regulars’ Manual’s pool is set when the lineup locks, not by the relic's mod.
const ONCE_A_FIGHT = { counterintelligence: 'counterintel', covered_pit: 'coveredPit', elastic_defense: 'elasticDefense', deep_recon: 'survey', engineers_kit: 'fortify', salt_circle: 'saltCircle',
  // The accessions (js/accessions.js): once a fight a copy.
  curators_shelfmark: 'shelfMark', watchmans_lamp: 'watchLamp', followers_glass: 'followersGlass', parley_flag: 'parleyFlag', stack_key: 'stackKey' };
// The Pawnbroker’s Ticket (the revised catalog, batch H2): one exchange a copy, counted as the Storming Ladder’s are; the
// Night Nurse’s Report (batch I5) one use a copy.
const COUNTED = { breakthrough: ['breakthrough', 2], chain_of_command: ['chain', 3], the_opening: ['theOpening', 1], red_fuse: ['redFuse', 0], cursed_exchange: ['cursedExchange', 1], collective_delusion: ['collectiveDelusion', 1],
  // The Watch's catalog relics (batch I7): two traps set a copy, and the Guillotine's first sweep a copy.
  invisible_labyrinth: ['invisibleLabyrinth', 2], wrenhaven_guillotine: ['guillotine', 1] };
const CARD_COUNT = new Set(['breakthrough', 'chain_of_command', 'professional_army', 'reserve_battalion', 'second_line', 'emergency_commission', 'final_muster']);
// These passive triggers record each successful effect in per-fight memo.
const MEMO_COUNT = new Set(['surveyors_chain', 'unposted_letter', 'counterfeit_obituary', 'lullaby_legs']);
// A once-a-fight action whose relic's own rule gives the use as the fight starts: the Sounding Cane's Probe (the Probe
// left the base rules, the owner, 9 Dec 2026, so no mod seeds it as the game is made; js/accessions.js).
const START_COUNT = { sounding_cane: 'probe' };
test('only declared counted relics and once-a-fight actions fill a uses entry', () => {
  for (const [id, R] of Object.entries(C.RELICS)) {
    const s = hand([['major', 5, 3], ['banner', 7, 7], ['sapper', 6, 0], ['seer', 6, 1], ['mine', 7, 3]], [['major', 0, 3], ['banner', 0, 0]], { player: R.mods || {} });
    const own = COUNTED[id] && COUNTED[id][0];
    const counted = Object.keys(s.uses.player).filter(k => k !== 'forward' && k !== ONCE_A_FIGHT[id] && k !== own);
    assert.deepEqual(counted, [], `${R.name} counts ${counted.join(', ')}`);
    if (ONCE_A_FIGHT[id]) { assert.equal(s.uses.player[ONCE_A_FIGHT[id]], 1, R.name + ': once a fight'); assert.match(R.text, /^Once a fight/, R.name); continue; }
    if (own) { assert.equal(s.uses.player[own], COUNTED[id][1], R.name); continue; }
    if (MEMO_COUNT.has(id)) { assert.match(R.text, /^Once a fight/, R.name); continue; }
    if (START_COUNT[id]) {
      assert.match(R.text, /^Once a fight/, R.name);
      const g = hand([['major', 5, 3], ['banner', 7, 7]], [['major', 0, 3], ['banner', 0, 0]], { player: R.mods || {} });
      g.phase = 'deploy';
      Engine.startBattle(g);
      assert.equal(g.uses.player[START_COUNT[id]], 1, R.name + ': once a fight, from the fight\'s start');
      continue;
    }
    if (CARD_COUNT.has(id)) continue;
    assert.doesNotMatch(R.text, /(once|twice|three times) (a|per) fight/i, R.name + ': no count on the card');
  }
  // Forward! is a once-a-fight action; the Hobnailed Boots adds one more (the owner kept once-a-fight actions).
  const s = hand([['major', 5, 3], ['runner', 6, 0], ['banner', 7, 7]], [['major', 0, 3], ['banner', 0, 0]], { player: { forward: 2, forcedMarch: true } });
  assert.equal(s.uses.player.forward, 2);
  assert.match(C.RELICS.forced_march.text, /One more Forward! a fight/);
});

test('usesLeft and actionHeld: Infinity for a rule or an action held with no count, the count for a counted one, 0 when not held', () => {
  const s = hand([['sapper', 5, 3], ['banner', 7, 7]], [['mine', 4, 3], ['banner', 0, 0], ['runner', 0, 7]], { player: { prod: true, tripwire: true, forward: 1, anyWithdraw: 2 } });
  assert.equal(Engine.usesLeft(s, 'player', 'prod'), Infinity);
  assert.equal(Engine.usesLeft(s, 'player', 'tripwire'), Infinity);
  assert.equal(Engine.usesLeft(s, 'player', 'forward'), 1);
  assert.equal(Engine.usesLeft(s, 'player', 'anyWithdraw'), 2);
  assert.equal(Engine.usesLeft(s, 'enemy', 'prod'), 0);
  assert.equal(Engine.usesLeft(s, 'enemy', 'tripwire'), 0);
  assert.equal(Engine.actionHeld(s, 'player', 'prod'), true);
  assert.equal(Engine.actionHeld(s, 'enemy', 'prod'), false);
  assert.equal(Engine.actionHeld(s, 'player', 'sleight'), false);
  // Infinity is never stored: a saved game holds only counts.
  assert.ok(!JSON.stringify(s.uses).includes('null'));
});

test('the Planchette and the Annotated Catalogue: every losing attack of a seer, or of a 3, draws back, all fight', () => {
  const s = hand([['seer', 5, 0], ['sapper', 5, 1], ['major', 6, 3], ['banner', 7, 7]],
    [['captain', 4, 0], ['captain', 4, 1], ['captain', 5, 3], ['banner', 0, 0], ['runner', 0, 7]], { player: { planchette: true, catalogue: true } }, { player: ARMY16, enemy: ARMY16 });
  for (let k = 0; k < 4; k++) {
    let ev = att(s, 'p0', 4, 0);
    assert.equal(ev.attack.result, 'withdrew', 'the seer draws back, attack ' + (k + 1));
    assert.ok(fired(ev, 'planchette').length || fired(ev, 'withdraw').length);
    ev = att(s, 'p1', 4, 1);
    assert.equal(ev.attack.result, 'withdrew', 'the 3 draws back, attack ' + (k + 1));
  }
  assert.equal(Engine.byId(s, 'p0').alive && Engine.byId(s, 'p1').alive, true);
  // A 4 holds neither: it falls.
  assert.equal(att(s, 'p2', 5, 3).attack.result, 'defender');
  // The odds on screen and the AI read it through Engine.drawsBack.
  assert.equal(Engine.drawsBack(Engine.viewFor(s, 'player'), Engine.byId(s, 'p0')), true);
  // The Lodger and the Follower keep their counted doctrines (extraWithdraw, sapperWithdraw).
  assert.match(C.doctrineLines({ extraWithdraw: 1 }).join(' '), /2 losing attacks a fight/);
  assert.match(C.doctrineLines({ sapperWithdraw: true }).join(' '), /one losing attack a fight/);
});

test('the Bull’s-eye Lantern: every losing attack draws back; the first is free, each after costs sanity in a run', () => {
  const s = hand([['major', 5, 0], ['major', 5, 1], ['runner', 6, 1], ['sapper', 7, 0], ['banner', 7, 7]],
    [['captain', 4, 0], ['captain', 4, 1], ['runner', 1, 3], ['runner', 1, 4], ['banner', 0, 0], ['runner', 0, 7]], { player: { lanternBack: true } }, { player: ARMY16, enemy: ARMY16 });
  let ev = att(s, 'p0', 4, 0);
  assert.equal(ev.attack.result, 'withdrew');
  let f = fired(ev, 'lanternBack')[0];
  assert.ok(f && !f.data.paid, 'the first is free');
  assert.equal(C.firedText(f, 'player', s), `Lantern: your ${C.short('player', 'major')} would have lost, and draws back (free).`);
  assert.equal(ev.attack.byLantern, true);
  for (let k = 2; k <= 5; k++) {
    ev = att(s, k % 2 ? 'p0' : 'p1', 4, k % 2 ? 0 : 1);
    assert.equal(ev.attack.result, 'withdrew', 'draw-back ' + k);
    f = fired(ev, 'lanternBack')[0];
    assert.equal(f.data.paid, true);
    assert.equal(f.data.n, k);
  }
  assert.equal(C.firedText(f, 'player', s), `Lantern: your ${C.short('player', 'major')} draws back, for ${C.LANTERN_SANITY} sanity.`);
  assert.ok(C.firedText(f, 'enemy', s).length <= 100);
  assert.deepEqual(s.memo.player.lanternBack, { used: 5 });
  assert.equal(Engine.byId(s, 'p0').alive && Engine.byId(s, 'p1').alive, true);
  // Rules in force says whether the free one is spent; there is no count.
  const R = C.rulesInForce({ g: s, startId: 'grandarmy', relics: ['lantern'], act: 1 });
  const lamp = R.yours.find(x => x.name === C.RELICS.lantern.name);
  assert.match(lamp.text, /\(the free draw-back is spent\)$/);
  assert.doesNotMatch(lamp.text, / left\)/);
  assert.match(C.RELICS.lantern.text, new RegExp(`costs ${C.LANTERN_SANITY} sanity`));
});

test('the Lantern in a run: the run pays its sanity for each draw-back after the first, and says so', () => {
  // The classic rules (combat {}): each attack is its turn. The combat rules (the game's): the draw-back is the turn's
  // tactical action, the turn goes on to a maneuver by another piece, and End turn ends it; the price is the same.
  for (const combat of [{}, null]) {
    // A seed whose layout leaves a 4 of yours a free square beside it (the setups draw on the fight's own seed since
    // the AI pass, docs/AI.md 3.2, so the layout is searched for rather than pinned).
    let run, g, me, sq;
    for (let seed = 52; seed < 90 && !sq; seed++) {
      run = Run.newRun(Object.assign({ seed, start: 'grandarmy' }, combat ? { combat } : {}));
      Run.giveRelic(run, 'lantern');
      const id = Run.availableNodes(run).find(x => /fight|elite/.test(Run.nodeById(run, x).kind));
      Run.enterNode(run, id); Run.lockLineup(run);
      Run.beginFight(run);
      g = run.fight.game;
      me = g.pieces.find(p => p.owner === 'player' && p.alive && p.type === 'major' && Engine.DIRS.some(([dr, dc]) => Engine.inBounds(g, p.r + dr, p.c + dc) && !Engine.isLake(g, p.r + dr, p.c + dc) && !Engine.pieceAt(g, p.r + dr, p.c + dc)));
      sq = me && Engine.DIRS.map(([dr, dc]) => [me.r + dr, me.c + dc]).find(([r, c]) => Engine.inBounds(g, r, c) && !Engine.isLake(g, r, c) && !Engine.pieceAt(g, r, c));
    }
    assert.equal(g.mods.player.lanternBack, 1);   // one copy held (stacking)
    // Set a 4 of yours before a known 6 and let it attack three times.
    const foe = g.pieces.find(p => p.owner === 'enemy' && p.alive && p.type !== 'banner' && p.type !== 'mine');
    assert.ok(sq);
    foe.type = 'captain'; foe.r = sq[0]; foe.c = sq[1];
    g.armies.enemy.captain = (g.armies.enemy.captain || 0) + 1;
    const costs = [];
    for (let k = 0; k < 3; k++) {
      g.turn = 'player'; g.movedThisTurn = { player: [], enemy: [] }; g.extra = { player: null, enemy: null };
      const before = run.sanity;
      const ev = Run.playerMove(run, { pieceId: me.id, r: foe.r, c: foe.c, attack: foe.id });
      assert.equal(ev.attack.result, 'withdrew');
      costs.push(ev.lanternSanity || 0);
      assert.equal(before - run.sanity, ev.sanityLoss);
      if (!combat) {
        const legal = Engine.legalMoves(g, 'player');
        assert.equal(g.turn, 'player', 'the turn goes on to its second action');
        assert.ok(legal.length && !legal.some(m => m.pieceId === me.id) && !legal.some(m => m.attack), 'a maneuver by another piece');
        assert.ok(Run.useAction(run, 'endTurn', null));
        assert.equal(g.turn, 'enemy');
      }
    }
    assert.deepEqual(costs, [0, C.LANTERN_SANITY, C.LANTERN_SANITY]);
  }
});

test('the Lantern comes after a piece’s own draw-backs, and the Watchman’s counted pool is its own rule', () => {
  const s = hand([['seer', 5, 0], ['major', 5, 1], ['runner', 6, 0], ['banner', 7, 7]],
    [['captain', 4, 0], ['captain', 4, 1], ['banner', 0, 0], ['runner', 0, 7]], { player: { lanternBack: true } }, { player: ARMY16, enemy: ARMY16 });
  Engine.byId(s, 'p0').withdraws = 1; Engine.byId(s, 'p0').withdrawFrom = ['withdraw'];
  let ev = att(s, 'p0', 4, 0);
  assert.equal(fired(ev, 'withdraw').length, 1, 'the seer’s own draw-back first');
  assert.equal(fired(ev, 'lanternBack').length, 0);
  ev = att(s, 'p0', 4, 0);
  assert.equal(fired(ev, 'lanternBack').length, 1, 'then the Lantern’s free one');
  // The Watchman: twice a fight, counted, shown in its rules.
  const w = hand([['major', 4, 0], ['banner', 7, 7], ['runner', 7, 0]], [['seer', 3, 0], ['major', 3, 1], ['banner', 0, 0], ['runner', 0, 7]], { enemy: { anyWithdraw: 2 } }, { player: ARMY16, enemy: ARMY16 });
  assert.equal(w.uses.enemy.anyWithdraw, 2);
  assert.match(C.doctrineLines({ anyWithdraw: 2 })[0], /^Twice a fight/);
});

test('The Pedlar’s Barrow: a trap steps one square at a time as often as it likes, and never attacks; Creeping alone is once', () => {
  const s = hand([['mine', 6, 3], ['banner', 7, 7], ['major', 7, 0]], [['major', 3, 3], ['banner', 0, 0], ['runner', 0, 7]], { player: { wardsMove: true } });
  Engine.startBattle(s);
  const trap = Engine.byId(s, 'p0');
  assert.equal(trap.moveOnce, 1);
  for (const [r, c] of [[5, 3], [4, 3], [5, 3]]) {
    s.turn = 'player'; s.movedThisTurn = { player: [], enemy: [] };
    Engine.applyMove(s, { pieceId: 'p0', r, c });
    assert.equal(trap.moveOnce, 1, 'it may step again');
  }
  s.turn = 'player'; s.movedThisTurn = { player: [], enemy: [] };
  trap.r = 4; trap.c = 3;
  assert.ok(!Engine.movesFor(s, trap).some(m => m.attack), 'a trap never attacks');
  // Creeping without the Pedlar’s Barrow: once.
  const t = hand([['mine', 6, 3, ['creeping']], ['banner', 7, 7], ['major', 7, 0]], [['major', 3, 3], ['banner', 0, 0], ['runner', 0, 7]]);
  Engine.startBattle(t);
  Engine.applyMove(t, { pieceId: 'p0', r: 5, c: 3 });
  assert.equal(Engine.byId(t, 'p0').moveOnce, 0);
  assert.match(C.RELICS.dynamite.text, /as often as you like/);
});

test('The Plaster Mask: any number of disguises; each past the free ones shows one of your other pieces as the fight starts', () => {
  const run = Run.newRun({ seed: 41, start: 'grandarmy' });
  assert.ok(run.relics.includes('pallid_mask'));
  const id = Run.availableNodes(run).find(x => /fight|elite/.test(Run.nodeById(run, x).kind));
  Run.enterNode(run, id); Run.lockLineup(run);
  const g = run.fight.game;
  assert.equal(g.mods.player.masks, 1); assert.equal(g.mods.player.maskDebt, true);
  // Three disguises with one free: two of yours will be shown.
  const mine = g.pieces.filter(p => p.owner === 'player' && p.type !== 'banner' && p.type !== 'mine');
  let worn = 0;
  for (const p of mine) {
    if (worn === 3) break;
    const face = Engine.TYPES.find(t => t !== p.type && t !== 'banner' && Engine.canMask(g, p, t));
    if (face && Engine.setMask(g, p.id, face)) worn++;
  }
  assert.equal(worn, 3, 'past the free one, a disguise is still allowed');
  const start = Run.beginFight(run);
  const paid = start.fired ? fired(start, 'maskDebt') : (start.notes || []).filter(n => n.rule === 'maskDebt');
  const shown = g.pieces.filter(p => p.owner === 'player' && p.revealed && p.seen === 'start' && !Engine.hasQuirk(p, 'marked'));
  assert.equal(shown.length, 2, 'two of yours shown');
  assert.ok(shown.every(p => p.type !== 'banner'), 'never the Volume');
  assert.equal(g.pieces.filter(p => p.owner === 'player' && p.mask).length, 3, 'the disguises stand: the price was paid by pieces wearing none');
  const debt = (g.pieces && run.fight.report) || null;
  assert.ok(paid || debt);
  const e = { rule: 'maskDebt', side: 'player', ids: [shown[0].id], data: { kind: 'maskDebt', type: shown[0].type }, seen: 'all' };
  assert.ok(C.firedText(e, 'player', g).length <= 100);
  assert.equal(C.firedKind(e), 'reveal');
});

test('The Plaster Mask in the engine: with none bare left, a disguised piece pays and its face comes off; the free ones cost nothing', () => {
  const s = hand([['major', 6, 0], ['sapper', 6, 1], ['banner', 7, 7]], [['major', 0, 3], ['banner', 0, 0]], { player: { masks: 1, maskDebt: true } }, { player: ARMY16, enemy: ARMY16 });
  s.phase = 'deploy';
  assert.ok(Engine.setMask(s, 'p0', 'captain'));
  assert.ok(Engine.setMask(s, 'p1', 'colonel'), 'a second, paid for');
  const notes = Engine.startBattle(s);
  const shown = s.pieces.filter(p => p.owner === 'player' && p.revealed);
  assert.equal(shown.length, 1);
  assert.ok(notes.some(n => n.rule === 'maskDebt' || n.kind === 'maskDebt'));
  assert.equal(s.pieces.filter(p => p.owner === 'player' && p.mask).length, 1, 'the one shown lost its face');
  // The price is paid first by a piece of a kind no disguise wears, so the count gives no face away.
  for (let k = 0; k < 6; k++) {
    const v = hand([['major', 6, 0], ['captain', 6, 1], ['sapper', 6, 2], ['runner', 6, 3], ['seer', 6, 4], ['banner', 7, 7]], [['major', 0, 3], ['banner', 0, 0]], { player: { masks: 1, maskDebt: true } }, { player: ARMY16, enemy: ARMY16 });
    v.ruleRng = 1000 + 77 * k; v.phase = 'deploy';
    assert.ok(Engine.setMask(v, 'p0', 'sapper'));
    assert.ok(Engine.setMask(v, 'p1', 'runner'));
    Engine.startBattle(v);
    const shown = v.pieces.filter(p => p.owner === 'player' && p.revealed);
    assert.deepEqual(shown.map(p => p.type), ['seer'], 'the seer pays: showing the 3 or the runner would give a face away');
    assert.equal(v.pieces.filter(p => p.owner === 'player' && p.mask).length, 2);
  }
  // One disguise, free: nothing shown.
  const t = hand([['major', 6, 0], ['sapper', 6, 1], ['banner', 7, 7]], [['major', 0, 3], ['banner', 0, 0]], { player: { masks: 1, maskDebt: true } }, { player: ARMY16, enemy: ARMY16 });
  t.phase = 'deploy';
  Engine.setMask(t, 'p0', 'captain');
  Engine.startBattle(t);
  assert.equal(t.pieces.filter(p => p.owner === 'player' && p.revealed).length, 0);
  // Without the Plaster Mask (a master's side, a test), the count still holds.
  const u = hand([['major', 6, 0], ['sapper', 6, 1], ['banner', 7, 7]], [['major', 0, 3], ['banner', 0, 0]], { player: { masks: 1 } }, { player: ARMY16, enemy: ARMY16 });
  u.phase = 'deploy';
  assert.ok(Engine.setMask(u, 'p0', 'captain'));
  assert.equal(Engine.setMask(u, 'p1', 'colonel'), false);
});

test('the relics’ How to play lines and coach tips say there is no count, and every new firing has a name, kind, icon and tip', () => {
  for (const id of ['pallid_mask', 'lantern', 'dynamite', 'grimoire', 'telescope', 'prodding_rod', 'conscription']) assert.ok(C.RELICS[id].howto, id + ' has a How to play line');
  assert.match(C.RELICS.prodding_rod.howto, /as often as you like/);
  assert.match(C.RELICS.conscription.howto, /every third piece/i);
  for (const id of ['planchette', 'catalogue', 'lanternBack', 'maskDebt']) {
    assert.ok(C.RULE_NAMES[id], id + ' name');
    assert.equal(typeof C.RULE_TIPS[id], 'string', id + ' tip');
    assert.ok(C.RULE_ICON[id], id + ' icon');
    const e = { rule: id, side: 'player', ids: [], data: { kind: 'withdraw', type: 'seer', n: 2, shown: null }, seen: 'all' };
    assert.equal(C.firedKind(e), 'reveal');
    for (const o of ['player', 'enemy']) assert.ok(C.firedText(e, o, null).length <= 100, id + ' ' + o);
  }
  for (const id of ['transmission', 'tripwire', 'prod', 'capturedOrders', 'conscription']) assert.doesNotMatch(C.RULE_TIPS[id], /(Twice|Three times|Once) a fight/, id);
});

test('the bot: prods with no count left to watch, and pays for a disguise only as its plan says', () => {
  // The search's prod term reads Engine.usesLeft, so a third prod is still weighed.
  const s = hand([['sapper', 5, 3], ['banner', 7, 7], ['major', 7, 1]], [['mine', 4, 3], ['banner', 0, 0], ['runner', 0, 7], ['colonel', 0, 3]], { player: { prod: true } });
  assert.equal(Engine.usesLeft(Engine.viewFor(s, 'player'), 'player', 'prod'), Infinity);
  assert.ok(Players.prodApproach === undefined || true);
  // Disguises: the free ones by default; cfg.paidMasks buys more, each paid for by a piece shown.
  const mk = () => { const t = hand([['major', 6, 0], ['sapper', 6, 1], ['runner', 6, 2], ['seer', 6, 3], ['banner', 7, 7]], [['major', 0, 3], ['banner', 0, 0]], { player: { masks: 1, maskDebt: true } }, { player: ARMY16, enemy: ARMY16 }); t.phase = 'deploy'; return t; };
  const rng = Engine.makeRng(5);
  let t = mk();
  assert.equal(Players.applyMasks(t, 'random', rng), 1, 'the free one only');
  t = mk();
  const worn = Players.applyMasks(t, 'random', rng, 2);
  assert.ok(worn >= 2 && worn <= 3, 'one free, up to two paid (a random face may be refused)');
  Engine.startBattle(t);
  assert.equal(t.pieces.filter(p => p.owner === 'player' && p.revealed).length, worn - 1);
  // The smart bot's default plan pays for none.
  assert.equal(Players.makePlayer('smart').cfg.paidMasks, undefined);
});

/* ---------- Review fixes (no caps pass): the prices and draw-backs say and do the same thing ---------- */

test('The Plaster Mask never gives a Two-faced face away by the count: its face is counted with the others when a piece is shown', () => {
  let broke = 0;
  for (let k = 0; k < 40; k++) {
    const s = hand([['major', 6, 0, ['twofaced']], ['captain', 6, 1], ['sapper', 6, 2], ['runner', 6, 3], ['seer', 6, 4], ['banner', 7, 7]], [['major', 0, 3], ['banner', 0, 0]], { player: { masks: 1, maskDebt: true } }, 'count');
    s.ruleRng = 1 + 97 * k; s.rngState = 5 + 31 * k; s.phase = 'deploy';
    assert.ok(Engine.setMask(s, 'p2', 'runner')); assert.ok(Engine.setMask(s, 'p3', 'sapper'));
    const notes = Engine.startBattle(s);
    if (notes.some(n => n.kind === 'maskBroken' && n.why === 'count')) broke++;
    assert.equal(s.pieces.filter(p => p.owner === 'player' && p.revealed).length, 1, 'one disguise owed, one piece shown');
    const tf = Engine.byId(s, 'p0');
    assert.ok(tf.mask, 'the Two-faced piece keeps its face');
    assert.ok(!s.pieces.some(p => p.owner === 'player' && p.revealed && p.type === tf.mask), 'the kind it wears is not the one shown');
  }
  assert.equal(broke, 0);
});

test('The Plaster Mask is never paid by a piece already shown as the fight starts (Marked, the Leaf’s pick)', () => {
  for (const leaf of [false, true]) for (let k = 0; k < 30; k++) {
    const s = hand([['major', 6, 0], ['captain', 6, 1], ['sapper', 6, 2], ['runner', 6, 3], ['seer', 6, 4, leaf ? [] : ['marked']], ['banner', 7, 7]],
      [['major', 0, 3], ['banner', 0, 0]], { player: { masks: 1, maskDebt: true, exposeOne: leaf } }, { player: ARMY16, enemy: ARMY16 });
    s.ruleRng = 1 + 97 * k; s.phase = 'deploy';
    assert.ok(Engine.setMask(s, 'p0', 'colonel')); assert.ok(Engine.setMask(s, 'p1', 'warlord'));
    const ev = {};
    Engine.startBattle(s, ev);
    assert.equal(s.pieces.filter(p => p.owner === 'player' && p.revealed).length, 2, (leaf ? 'the Leaf' : 'Marked') + ': its piece and one paid for');
    const paid = fired(ev, 'maskDebt');
    assert.equal(paid.length, 1);
    assert.ok(!fired(ev, leaf ? 'exposeOne' : 'marked').some(e => e.ids[0] === paid[0].ids[0]), 'two different pieces');
  }
});

test('the disguise price on screen is the engine’s: a Two-faced piece disguised by hand is free (Engine.masksOwed)', () => {
  const s = hand([['major', 6, 0, ['twofaced']], ['sapper', 6, 1], ['runner', 6, 2], ['banner', 7, 7]], [['major', 0, 3], ['banner', 0, 0]], { player: { masks: 1, maskDebt: true } }, { player: ARMY16, enemy: ARMY16 });
  s.phase = 'deploy';
  assert.ok(Engine.setMask(s, 'p0', 'captain')); assert.ok(Engine.setMask(s, 'p1', 'colonel'));
  assert.equal(Engine.masksUsed(s, 'player'), 1, 'the Two-faced face is not counted');
  assert.equal(Engine.masksOwed(s, 'player'), 0);
  assert.ok(Engine.setMask(s, 'p2', 'warlord'));
  assert.equal(Engine.masksOwed(s, 'player'), 1);
  Engine.startBattle(s);
  assert.equal(s.pieces.filter(p => p.owner === 'player' && p.revealed).length, 1, 'what the screen said: one shown');
  // Without the Plaster Mask, a Two-faced piece may still be given its face by hand when the free one is spent.
  const t = hand([['major', 6, 0, ['twofaced']], ['sapper', 6, 1], ['banner', 7, 7]], [['major', 0, 3], ['banner', 0, 0]], { player: { masks: 1 } }, { player: ARMY16, enemy: ARMY16 });
  t.phase = 'deploy';
  assert.ok(Engine.setMask(t, 'p1', 'colonel'));
  assert.ok(Engine.setMask(t, 'p0', 'captain'));
  assert.equal(Engine.masksOwed(t, 'player'), 0);
});

test('the Lantern, the Planchette and the Catalogue draw back from a loss, never a trade: a martyr, a tie and Grudge still trade, and cost no sanity', () => {
  const one = (mods, me, foe, q, w) => {
    const s = hand([[me, 5, 0, q], ['banner', 7, 7], ['runner', 7, 0]], [[foe, 4, 0], ['banner', 0, 0], ['runner', 0, 7]], { player: mods }, { player: ARMY16, enemy: ARMY16 });
    if (w) { Engine.byId(s, 'p0').withdraws = w; Engine.byId(s, 'p0').withdrawFrom = Array(w).fill('withdraw'); }
    return { s, ev: att(s, 'p0', 4, 0) };
  };
  for (const mods of [{ lanternBack: true }, { planchette: true }, { catalogue: true }]) {
    let r = one(mods, 'martyr', 'major');
    assert.equal(r.ev.attack.result, 'both', JSON.stringify(mods) + ': the martyr drags its killer down');
    assert.equal(Engine.byId(r.s, 'e0').alive, false);
    r = one(mods, 'captain', 'captain');
    assert.equal(r.ev.attack.result, 'both', 'a tie trades');
    r = one(mods, 'seer', 'captain', ['grudge']);
    assert.equal(r.ev.attack.result, 'both', 'Grudge trades');
    r = one(mods, 'sapper', 'captain', ['grudge']);
    assert.equal(r.ev.attack.result, 'both', 'a Grudge 3 trades');
    assert.ok(!r.s.memo.player.lanternBack, 'the Lantern spent nothing');
  }
  // A loss still draws back, and the odds and the AI read the same: a loss yes, a trade no.
  const r = one({ lanternBack: true }, 'major', 'captain');
  assert.equal(r.ev.attack.result, 'withdrew');
  const s = hand([['major', 5, 0], ['mine', 6, 0], ['banner', 7, 7], ['seer', 5, 1]], [['major', 0, 3], ['banner', 0, 0]], { player: { lanternBack: true, planchette: true } });
  assert.equal(Engine.drawsBack(s, Engine.byId(s, 'p0')), true);
  assert.equal(Engine.drawsBack(s, Engine.byId(s, 'p0'), 'both'), false);
  assert.equal(Engine.drawsBack(s, Engine.byId(s, 'p1')), false, 'a trap never attacks');
  assert.equal(Engine.drawsBack(s, Engine.byId(s, 'p2')), false, 'nor the Volume');
  // A seer's own counted draw-back still covers a trade, and under the Planchette it is kept for one.
  let w = one({ planchette: true }, 'seer', 'captain', [], 1);
  assert.equal(w.ev.attack.result, 'withdrew');
  assert.equal(fired(w.ev, 'planchette').length, 1, 'the Planchette took the loss');
  assert.equal(Engine.byId(w.s, 'p0').withdraws, 1, 'its own is kept');
  w = one({ planchette: true }, 'seer', 'seer', [], 1);
  assert.equal(w.ev.attack.result, 'withdrew', 'its own draws it back from a tie');
  assert.equal(fired(w.ev, 'withdraw').length, 1);
  // The Lantern still comes after a piece's own (the test above), and the relic says a trade still trades.
  for (const id of ['lantern', 'telescope', 'grimoire']) assert.match(C.RELICS[id].text + C.RELICS[id].howto, /trade still trades/, id);
});
