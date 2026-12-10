'use strict';
/* The revised relic catalog, batch F (docs/RELIC_CATALOG.md): actions. Each relic keeps its action in the bank (drawn
 * with J: js/revisions.js drawBanked) or arms it at once through the grant system (the Locksmith's Hand, the Night-Ward Speaking Tube,
 * the Locomotive Builder’s Plate). Nothing here was dealt before the grant system and the bank worked (batches A to E). */
const test = require('node:test');
const assert = require('node:assert/strict');
const { Engine, hand, hidden, go, mine, fired, fireOn } = require('./helpers/catalog.js');
const Run = require('../js/run.js');
const C = require('../js/content.js');

// The relic audit (docs/RELIC_AUDIT.md) retired the Thirteen-Hour Watch, the Empty Sheath, the Poacher's Glove and the
// Dead Man's Wire, and merged the Nesting Instinct and the False Retreat into other relics; their rules are still tested
// below through their mods.
const BATCH = ['unbroken_line', 'locksmiths_hand', 'common_man', 'black_communion', 'gnawed_whistle', 'funeral_procession', 'other_voice',
  'generals_last_order', 'surveyors_compass', 'living_perimeter', 'moving_fortress', 'great_locomotive'];
// Seven of the batch became tactics, two of them merged into another (docs/ENGINE_REWORK.md 9.1): a card is either.
const card = id => C.RELICS[id] || C.TACTICS[id] || C.TACTICS[C.MERGED_RELICS[id]];
const dealt = (run, id) => (C.RELICS[id] ? Run.relicPool(run).indexOf(id) >= 0 : Run.tacticOpen(run, card(id)));
const bank = s => (s.memo.player && s.memo.player.bank) || [];
const of = (s, src) => bank(s).filter(b => b.src === src);
// A kept action drawn with J (the flag of any catalog relic held makes J the side's: the hands below set one).
function draw(s, pick) {
  const ts = Engine.ACTIONS.drawBanked.targets(Engine.viewFor(s, 'player'), 'player');
  const t = ts.find(pick || (() => true));
  assert.ok(t, 'a kept action to draw');
  return Engine.useAction(s, 'player', 'drawBanked', t);
}
const armed = s => (s.extra.player && (s.extra.player.armed || s.extra.player.primed)) ? s.extra.player : null;
// A side's mods with the relic's flag on, so the bank's J is held.
const M = (flag, k, more) => Object.assign({ [flag]: k || 1, ['xf_' + flag]: 1 }, more || {});
// A soldier that draws back from its first losing attack (the Deserter’s Discharge Paper gives every soldier one draw-back).
function coward(s, id) {
  const p = Engine.byId(s, id);
  s.mods.player.immortalCoward = 1;
  p.withdrawFrom = Engine.withdrawSources(s, p);
  p.withdraws = p.withdrawFrom.length;
  return p;
}

test('batch F: every relic has its flag, icon, stack line and a mod default, and is dealt only with its flag', () => {
  for (const id of BATCH) {
    if (C.MERGED_RELICS[id]) { assert.ok(card(id), id + ' merged'); continue; }
    const R = card(id);
    assert.ok(R && R.flag && Engine.XFLAGS[R.flag].group === 'catalog', id);
    assert.equal(Engine.CATALOG_RELICS[id], R.flag);
    assert.ok(R.icon && R.icon !== 'r_unknown' && typeof R.stack.line(2) === 'string', id);
    for (const k of Object.keys(R.mods || {})) assert.equal(typeof Engine.MOD_DEFAULTS[k], 'number', id + ' ' + k);
    assert.ok(!/(once|twice|three times) (a|per) fight/i.test(R.text), id + ': no cap a fight in its text');
  }
  // Each party's relics go to its own expedition only; the rest wait for what they need.
  const PARTY = { unbroken_line: 'grandarmy', generals_last_order: 'grandarmy', gnawed_whistle: 'kennel',
    surveyors_compass: 'dig', living_perimeter: 'watch', moving_fortress: 'watch', great_locomotive: 'works' };
  for (const [id, party] of Object.entries(PARTY)) assert.equal(card(id).party, party, id);
  const on = Run.newRun({ seed: 3, start: 'grandarmy', flags: ['group:catalog'] });
  on.act = 3;
  for (const id of ['unbroken_line', 'funeral_procession', 'other_voice', 'generals_last_order'])
    assert.ok(dealt(on, id), id + ' dealt to the Grand Army on floor III');
  for (const id of ['gnawed_whistle', 'surveyors_compass', 'living_perimeter', 'moving_fortress', 'great_locomotive'])
    assert.ok(!dealt(on, id), id + ' is another expedition’s');
  // The Black Glass Chalice waits for a rite to read.
  assert.ok(!dealt(on, 'black_communion'));
  assert.ok(Run.needsMet(Object.assign({}, on, { ritebook: ['quietMind'] }), 'rites'));
  // Under the classic rules none is dealt; in the base game each waits for its own flag (named off, it is not dealt).
  assert.deepEqual(Run.relicPool(Run.newRun({ seed: 3, start: 'grandarmy', flags: ['classic'] })).filter(id => BATCH.indexOf(id) >= 0), []);
  for (const id of BATCH.filter(x => !C.MERGED_RELICS[x])) {
    const off = Run.newRun({ seed: 3, start: 'grandarmy', flags: ['-' + card(id).flag] });
    off.act = 3;
    assert.ok(!dealt(off, id), id + ' is not dealt with its own flag off');
  }
});

test('The Thirteen-Hour Watch: the first draw-back in each fight keeps a look until your next turn ends', () => {
  const s = hand([['major', 4, 2], ['banner', 5, 5]], [['colonel', 3, 2], ['runner', 3, 3, hidden], ['banner', 0, 0]], { player: M('thirteenthHour') });
  coward(s, 'p0');
  const back = go(s, 'p0', 3, 2);
  assert.equal(back.attack.result, 'withdrew');
  assert.equal(fired(back, 'thirteenthHour').length, 1);
  assert.deepEqual(of(s, 'thirteenthHour').map(b => [b.type, b.by]), [['recon', 'p0']]);
  // A second draw-back keeps nothing more (one a copy in each fight).
  Engine.byId(s, 'p0').withdraws = 1;
  assert.equal(fired(mine(s, 'p0', 3, 2), 'thirteenthHour').length, 0);
  // The look compares the soldier with the hidden horror beside it.
  s.turn = 'player'; s.extra.player = null; s.movedThisTurn.player = [];
  const p = Engine.byId(s, 'p0');
  p.r = 4; p.c = 3;
  const ev = draw(s, t => t.src === 'thirteenthHour');
  assert.ok(ev);
  assert.equal(of(s, 'thirteenthHour').length, 0);
});

test('The Thirteen-Hour Watch: an unused look lapses as your next turn ends', () => {
  const s = hand([['major', 4, 2], ['banner', 5, 5]], [['colonel', 3, 2], ['banner', 0, 0]], { player: M('thirteenthHour') });
  coward(s, 'p0');
  go(s, 'p0', 3, 2);
  const until = of(s, 'thirteenthHour')[0].until;
  assert.equal(until, s.turnCount + 1, 'the turn the draw-back was on ends; the next of yours is the last');
  fireOn(s, 'turnEnd', { side: 'player' });
  assert.equal(of(s, 'thirteenthHour').length, 1, 'kept through the turn it was won on');
  s.turnCount = until;
  fireOn(s, 'turnEnd', { side: 'player' });
  assert.equal(of(s, 'thirteenthHour').length, 0);
});

test('The Empty Sheath: the first horror you knew and destroy keeps a look; a hidden one keeps nothing', () => {
  const s = hand([['colonel', 4, 2], ['banner', 5, 5]], [['major', 3, 2], ['runner', 2, 2, hidden], ['sapper', 3, 3], ['banner', 0, 0]], { player: M('emptySheath') });
  const ev = go(s, 'p0', 3, 2);
  assert.equal(ev.attack.result, 'attacker');
  assert.equal(fired(ev, 'emptySheath').length, 1);
  assert.deepEqual(of(s, 'emptySheath').map(b => [b.type, b.by]), [['recon', 'p0']]);
  // One a copy: the second known kill keeps nothing.
  assert.equal(fired(mine(s, 'p0', 3, 3), 'emptySheath').length, 0);
  const t = hand([['colonel', 4, 2], ['banner', 5, 5]], [['major', 3, 2, hidden], ['banner', 0, 0]], { player: M('emptySheath') });
  assert.equal(fired(go(t, 'p0', 3, 2), 'emptySheath').length, 0, 'a horror not known before the attack');
});

test('The Poacher’s Glove: a trap chosen as you arrange steps twice more; the choice is yours alone', () => {
  const s = hand([['mine', 4, 2], ['mine', 4, 4], ['major', 5, 2], ['banner', 5, 5]], [['major', 0, 3], ['banner', 0, 0]], { player: M('poachersGlove') });
  s.phase = 'deploy';
  assert.ok(Engine.deployAction(s, 'player', 'poachersGlove', 'p0'));
  assert.deepEqual(s.memo.player.poachersGlove.ids, ['p0']);
  // One trap a copy: choosing another moves the glove.
  assert.ok(Engine.deployAction(s, 'player', 'poachersGlove', 'p1'));
  assert.deepEqual(s.memo.player.poachersGlove.ids, ['p1']);
  assert.equal(Engine.viewFor(s, 'enemy').memo.player.poachersGlove, undefined, 'the horrors never see the choice');
  s.phase = 'battle';
  const ev = fireOn(s, 'fightStart');
  assert.equal(fired(ev, 'poachersGlove').length, 1);
  assert.equal(Engine.byId(s, 'p1').moveOnce, 2);
  assert.equal(Engine.byId(s, 'p0').moveOnce, 0);
  // Two copies: two traps.
  const t = hand([['mine', 4, 2], ['mine', 4, 4], ['banner', 5, 5]], [['major', 0, 3], ['banner', 0, 0]], { player: M('poachersGlove', 2) });
  t.phase = 'deploy';
  Engine.deployAction(t, 'player', 'poachersGlove', 'p0');
  Engine.deployAction(t, 'player', 'poachersGlove', 'p1');
  assert.deepEqual(t.memo.player.poachersGlove.ids, ['p0', 'p1']);
});

test('Dead Man’s Wire: the first of yours to fall beside a trap gives that trap two steps', () => {
  const s = hand([['runner', 4, 2], ['mine', 5, 2], ['sapper', 4, 3], ['banner', 5, 5]], [['colonel', 3, 2], ['colonel', 3, 3], ['banner', 0, 0]], { player: M('deadMansWire') });
  s.turn = 'enemy';
  const ev = go(s, 'e0', 4, 2);
  assert.equal(ev.attack.result, 'attacker');
  assert.equal(fired(ev, 'deadMansWire').length, 1);
  assert.equal(Engine.byId(s, 'p1').moveOnce, 2);
  // One a copy in each fight.
  s.turn = 'enemy'; s.extra.enemy = null; s.movedThisTurn.enemy = [];
  assert.equal(fired(go(s, 'e1', 4, 3), 'deadMansWire').length, 0);
});

test('The Drill Sergeant’s Pace Stick: a draw-back by Steel keeps one free step for a soldier beside it; drawing one drops the other', () => {
  const s = hand([['major', 4, 2], ['runner', 5, 2], ['sapper', 4, 3], ['banner', 5, 5]], [['captain', 3, 2], ['banner', 0, 0]], { player: M('unbrokenLine', 1, { steel: 1 }) });
  assert.ok(Engine.useAction(s, 'player', 'steel', null));
  const ev = go(s, 'p0', 3, 2);
  assert.equal(ev.attack.result, 'withdrew');
  assert.equal(fired(ev, 'unbrokenLine').length, 1);
  assert.deepEqual(of(s, 'unbrokenLine').map(b => b.by).sort(), ['p1', 'p2']);
  s.turn = 'player'; s.extra.player = null; s.movedThisTurn.player = [];
  assert.ok(draw(s, t => t.src === 'unbrokenLine' && t.by === 'p2'));
  assert.equal(of(s, 'unbrokenLine').length, 0, 'one choice for the two');
  // A draw-back by anything else keeps nothing.
  const t = hand([['major', 4, 2], ['runner', 5, 2], ['banner', 5, 5]], [['captain', 3, 2], ['banner', 0, 0]], { player: M('unbrokenLine') });
  coward(t, 'p0');
  assert.equal(fired(go(t, 'p0', 3, 2), 'unbrokenLine').length, 0);
});

test('The Kennel’s Nesting Box: a dog that comes out from under a fallen dog keeps an attack on a horror you know', () => {
  const s = hand([['runner', 4, 2, { under: ['p1'] }], ['runner', -1, -1, { piled: true, underHost: 'p0' }], ['banner', 5, 5]],
    [['major', 3, 2], ['sapper', 3, 3], ['runner', 4, 4, hidden], ['banner', 0, 0]], { player: M('nestingInstinct') });
  fireOn(s, 'fightStart');
  assert.deepEqual(s.memo.player.nestingInstinct.piled, ['p1']);
  s.turn = 'enemy';
  go(s, 'e0', 4, 2);
  const out = Engine.byId(s, 'p1');
  assert.ok(out.alive && !out.piled && out.r === 4 && out.c === 2, 'the next dog stands on the square');
  assert.deepEqual(of(s, 'nestingInstinct').map(b => [b.type, b.by, !!b.knownTarget]), [['strike', 'p1', true]]);
  // Drawn after a move, it is armed for that dog, which may attack only a horror it knows.
  s.turn = 'player'; s.extra.player = null; s.movedThisTurn.player = ['p9'];
  assert.ok(draw(s, t => t.src === 'nestingInstinct'));
  assert.equal(armed(s).src, 'nestingInstinct');
  const moves = Engine.movesFor(s, out);
  assert.ok(moves.some(m => m.r === 3 && m.c === 2 && m.attack), 'the horror that came onto the pile is known');
  assert.ok(!moves.some(m => m.r === 4 && m.c === 4), 'a hidden horror is no target');
});

test('The Flat-Noted Bugle: a draw-back makes the soldier fight two ranks higher in its next attack; the first keeps an attack', () => {
  const s = hand([['sapper', 4, 2], ['banner', 5, 5]], [['colonel', 3, 2], ['major', 4, 3], ['banner', 0, 0]], { player: M('falseRetreat') });
  coward(s, 'p0');
  const back = go(s, 'p0', 3, 2);
  assert.equal(back.attack.result, 'withdrew');
  assert.equal(fired(back, 'falseRetreat')[0].data.kind, 'strike');
  assert.equal(Engine.byId(s, 'p0').combatMark.falseRetreat, 2);
  assert.deepEqual(of(s, 'falseRetreat').map(b => [b.type, !!b.knownTarget]), [['strike', true]]);
  // The Deserter’s Discharge Paper’s mark lowers it one: a 3 fights as a 4 against a 4.
  assert.equal(mine(s, 'p0', 4, 3).attack.result, 'both');
});

test('The Flat-Noted Bugle: a later draw-back raises the rank but keeps no other attack', () => {
  const s = hand([['sapper', 4, 2], ['banner', 5, 5]], [['colonel', 3, 2], ['banner', 0, 0]], { player: M('falseRetreat') });
  const p = coward(s, 'p0');
  go(s, 'p0', 3, 2);
  p.withdraws = 1;
  const again = mine(s, 'p0', 3, 2);
  assert.equal(again.attack.result, 'withdrew');
  assert.equal(fired(again, 'falseRetreat')[0].data.kind, 'rank');
  assert.equal(of(s, 'falseRetreat').length, 1);
});

test('The Flat-Noted Bugle: an attack made with the kept attack keeps no other, even with copies to spare', () => {
  const s = hand([['sapper', 4, 2], ['banner', 5, 5]], [['warlord', 3, 2], ['banner', 0, 0]], { player: M('falseRetreat', 2) });
  const p = coward(s, 'p0');
  assert.equal(go(s, 'p0', 3, 2).attack.result, 'withdrew');
  assert.equal(of(s, 'falseRetreat').length, 1);
  // Drawn after a move of the turn's, it is armed at once for its soldier.
  s.turn = 'player'; s.extra.player = null; s.movedThisTurn.player = ['p9'];
  assert.ok(draw(s, t => t.src === 'falseRetreat'));
  assert.equal(armed(s).src, 'falseRetreat');
  p.withdraws = 1;
  const again = go(s, 'p0', 3, 2);
  assert.equal(again.attack.result, 'withdrew', 'a 3, four higher and one lower, still loses to a 7');
  assert.equal(fired(again, 'falseRetreat')[0].data.kind, 'rank');
  assert.equal(of(s, 'falseRetreat').length, 0);
});

test('The Locksmith’s Hand: a trap’s first step each turn gives the turn its move back', () => {
  const s = hand([['mine', 4, 2, { moveOnce: 2 }], ['major', 5, 0], ['banner', 5, 5]], [['major', 0, 3], ['banner', 0, 0]], { player: M('locksmithsHand') });
  const ev = go(s, 'p0', 4, 3);
  assert.equal(fired(ev, 'locksmithsHand').length, 1);
  assert.equal(s.turn, 'player', 'the turn goes on');
  assert.equal(armed(s).src, 'locksmithsHand');
  // The trap's second step on the same turn gives nothing more.
  s.extra.player = null;
  const again = go(s, 'p0', 4, 4);
  assert.equal(fired(again, 'locksmithsHand').length, 0);
});

test('The Unranked Ration Card: each rank 1 fielded keeps a free step for itself; copies keep more', () => {
  const s = hand([['assassin', 4, 2], ['martyr', 4, 3], ['major', 4, 4], ['banner', 5, 5]], [['major', 0, 3], ['banner', 0, 0]], { player: M('commonMan', 2) });
  const ev = fireOn(s, 'fightStart');
  assert.equal(fired(ev, 'commonMan')[0].data.n, 2);
  assert.deepEqual(of(s, 'commonMan').map(b => [b.by, b.n, b.free]), [['p0', 2, true], ['p1', 2, true]]);
  // A free step is no move of the turn's.
  assert.ok(draw(s, t => t.src === 'commonMan' && t.by === 'p0' && t.r === 3));
  assert.equal(Engine.byId(s, 'p0').r, 3);
  assert.equal(s.turn, 'player');
  assert.equal(of(s, 'commonMan').find(b => b.by === 'p0').n, 1);
});

test('The Black Glass Chalice: a rite read keeps a step or a look for a mutated soldier; the first may keep an attack', () => {
  const s = hand([['major', 4, 2, { quirks: ['gills'] }], ['sapper', 4, 3], ['banner', 5, 5]], [['major', 0, 3], ['banner', 0, 0]], { player: M('blackCommunion') });
  const ev = fireOn(s, 'acted', { side: 'player', action: 'rite' });
  assert.equal(fired(ev, 'blackCommunion')[0].data.kind, 'strike');
  assert.deepEqual(of(s, 'blackCommunion').map(b => [b.by, b.type]), [['p0', 'step'], ['p0', 'recon'], ['p0', 'strike']]);
  fireOn(s, 'acted', { side: 'player', action: 'rite' });
  assert.equal(of(s, 'blackCommunion').filter(b => b.type === 'strike').length, 1, 'the second rite keeps no attack');
  // No mutated soldier: nothing.
  const t = hand([['major', 4, 2], ['banner', 5, 5]], [['major', 0, 3], ['banner', 0, 0]], { player: M('blackCommunion') });
  assert.equal(fired(fireOn(t, 'acted', { side: 'player', action: 'rite' }), 'blackCommunion').length, 0);
});

test('The Gnawed Whistle: the first kill each turn lets another dog near it step one square nearer', () => {
  const s = hand([['major', 4, 2], ['runner', 5, 2], ['runner', 5, 0], ['banner', 5, 5]], [['sapper', 3, 2], ['banner', 0, 0]], { player: M('gnawedWhistle') });
  const ev = go(s, 'p0', 3, 2);
  assert.equal(fired(ev, 'gnawedWhistle').length, 1);
  assert.deepEqual(of(s, 'gnawedWhistle').map(b => b.by), ['p1'], 'the dog four squares off is too far');
  s.extra.player = null; s.turn = 'player';
  const ts = Engine.ACTIONS.drawBanked.targets(Engine.viewFor(s, 'player'), 'player').filter(t => t.src === 'gnawedWhistle');
  assert.deepEqual(ts.map(t => [t.r, t.c]), [[4, 2]], 'only nearer the kill');
});

test('The Mourning Band: a soldier beside the fallen may step into its square, once a round', () => {
  const s = hand([['runner', 4, 2], ['sapper', 5, 2], ['major', 4, 3], ['banner', 5, 5]], [['colonel', 3, 2], ['colonel', 3, 3], ['banner', 0, 0]], { player: M('funeralProcession') });
  s.turn = 'enemy';
  const ev = go(s, 'e0', 4, 2);
  assert.equal(fired(ev, 'funeralProcession').length, 1);
  assert.deepEqual(of(s, 'funeralProcession').map(b => [b.by, b.to]).sort(), [['p1', [4, 2]], ['p2', [4, 2]]]);
  // The horror stands on the square now: the step waits until it is empty.
  assert.equal(Engine.ACTIONS.drawBanked.targets(Engine.viewFor(s, 'player'), 'player').filter(t => t.src === 'funeralProcession').length, 0);
  s.turn = 'enemy'; s.extra.enemy = null; s.movedThisTurn.enemy = [];
  assert.equal(fired(go(s, 'e1', 4, 3), 'funeralProcession').length, 0, 'once a round');
});

test('The Night-Ward Speaking Tube: one more move or attack, once in each fight a copy, priced 6 sanity in a descent', () => {
  const s = hand([['major', 4, 2], ['sapper', 4, 4], ['banner', 5, 5]], [['major', 0, 3], ['banner', 0, 0]], { player: M('otherVoice') });
  assert.ok(Engine.canAction(s, 'player', 'otherVoice'));
  const ev = Engine.useAction(s, 'player', 'otherVoice', null);
  assert.ok(ev);
  assert.equal(armed(s).src, 'otherVoice');
  assert.ok(armed(s).primed, 'before the first move it follows that move');
  go(s, 'p0', 3, 2);
  assert.equal(s.turn, 'player', 'the turn has one more move');
  go(s, 'p1', 4, 3);
  assert.equal(s.turn, 'enemy');
  s.turn = 'player'; s.movedThisTurn.player = [];
  assert.ok(!Engine.canAction(s, 'player', 'otherVoice'), 'one a copy in each fight');
  assert.equal(Run.OTHER_VOICE, 6);
});

test('The General’s Sealed Envelope: your highest falls; every other soldier keeps a free step and fights two higher in its next clash', () => {
  const s = hand([['captain', 4, 2], ['runner', 4, 3], ['sapper', 5, 0], ['banner', 5, 5]], [['warlord', 3, 2], ['major', 3, 3], ['banner', 0, 0]], { player: M('generalsLastOrder') });
  s.turn = 'enemy';
  const ev = go(s, 'e0', 4, 2);
  assert.equal(fired(ev, 'generalsLastOrder')[0].data.n, 2);
  assert.equal(Engine.byId(s, 'p1').combatMark.lastOrder, 2);
  assert.deepEqual(of(s, 'generalsLastOrder').map(b => b.by).sort(), ['p1', 'p2']);
  // A 2 fights as a 4 against a 4, and the mark is spent.
  assert.equal(mine(s, 'p1', 3, 3).attack.result, 'both');
  // A soldier that is not the highest keeps nothing.
  const t = hand([['captain', 4, 4], ['runner', 4, 2], ['banner', 5, 5]], [['major', 3, 2], ['banner', 0, 0]], { player: M('generalsLastOrder') });
  t.turn = 'enemy';
  assert.equal(fired(go(t, 'e0', 4, 2), 'generalsLastOrder').length, 0);
});

test('Surveyor’s Compass: the first time a soldier comes out of the ground it keeps one more move or attack', () => {
  const s = hand([['sapper', 4, 2], ['banner', 5, 5]], [['major', 0, 3], ['banner', 0, 0]], { player: M('surveyorsCompass') });
  const p = Engine.byId(s, 'p0');
  const ev = fireOn(s, 'moved', { side: 'player', piece: p, from: [5, 2], to: [4, 2], how: 'tunnel' });
  assert.equal(fired(ev, 'surveyorsCompass').length, 1);
  assert.deepEqual(of(s, 'surveyorsCompass').map(b => [b.type, b.by]), [['act', 'p0']]);
  fireOn(s, 'moved', { side: 'player', piece: p, from: [5, 2], to: [4, 2], how: 'burrow' });
  assert.equal(of(s, 'surveyorsCompass').length, 1, 'the first time only');
  fireOn(s, 'moved', { side: 'player', piece: p, from: [5, 2], to: [4, 2], how: 'step' });
  assert.equal(of(s, 'surveyorsCompass').length, 1);
});

test('The Watch’s Pole Lantern: a horror the wire destroys keeps a free step for each trap holding the wire', () => {
  const s = hand([['mine', 4, 0], ['mine', 4, 3], ['banner', 5, 5]], [['major', 3, 2], ['banner', 0, 0]], { player: M('livingPerimeter') });
  s.memo.player.wire = { a: 'p0', b: 'p1' };
  const e0 = Engine.byId(s, 'e0');
  const ev = fireOn(s, 'killed', { side: 'player', piece: e0, killer: null, cause: 'wire' });
  assert.equal(fired(ev, 'livingPerimeter')[0].data.n, 2);
  assert.deepEqual(of(s, 'livingPerimeter').map(b => b.by).sort(), ['p0', 'p1']);
  fireOn(s, 'killed', { side: 'player', piece: e0, killer: null, cause: 'wire' });
  assert.equal(of(s, 'livingPerimeter').length, 2, 'once a round');
  assert.equal(fired(fireOn(s, 'killed', { side: 'player', piece: e0, killer: null, cause: 'fight' }), 'livingPerimeter').length, 0);
});

test('The Siege Wheel: once a turn, a trap beside the square a soldier left may step after it', () => {
  const s = hand([['major', 4, 2], ['mine', 5, 2], ['sapper', 4, 4], ['mine', 5, 4], ['banner', 5, 5]], [['major', 0, 3], ['banner', 0, 0]], { player: M('movingFortress') });
  const ev = go(s, 'p0', 3, 2);
  assert.equal(fired(ev, 'movingFortress').length, 1);
  assert.deepEqual(of(s, 'movingFortress').map(b => b.by), ['p1']);
  assert.equal(s.turn, 'enemy', 'the step was the turn’s move: the trap’s step waits for your next turn');
  // The trap's kept step goes into the square the soldier left.
  s.turn = 'player'; s.extra.player = null; s.movedThisTurn.player = [];
  assert.ok(draw(s, t => t.src === 'movingFortress' && t.r === 4 && t.c === 2));
  assert.equal(Engine.byId(s, 'p1').r, 4);
  // Once a turn a copy.
  s.turn = 'player'; s.extra.player = null; s.movedThisTurn.player = [];
  assert.equal(fired(go(s, 'p2', 4, 3), 'movingFortress').length, 0);
});

test('The Locomotive Builder’s Plate: the lead engine takes three steam from the engines behind it for one more move or attack of its own', () => {
  const s = hand([['major', 4, 2, { steam: 1 }], ['sapper', 5, 2, { steam: 2 }], ['sapper', 5, 1, { steam: 2 }], ['banner', 5, 5]], [['major', 0, 3], ['banner', 0, 0]], { player: M('greatLocomotive') });
  s.memo.player.train = { ids: ['p0', 'p1', 'p2'] };
  assert.ok(Engine.canAction(s, 'player', 'greatLocomotive'));
  assert.ok(Engine.useAction(s, 'player', 'greatLocomotive', null));
  assert.equal(Engine.byId(s, 'p2').steam, 0, 'the last car first');
  assert.equal(Engine.byId(s, 'p1').steam, 1);
  assert.equal(Engine.byId(s, 'p0').steam, 1, 'the lead keeps its own');
  assert.equal(armed(s).src, 'greatLocomotive');
  assert.ok(!Engine.canAction(s, 'player', 'greatLocomotive'), 'once a turn a copy, and the steam is spent');
  // Without the steam behind it, nothing.
  const t = hand([['major', 4, 2, { steam: 3 }], ['sapper', 5, 2, { steam: 2 }], ['banner', 5, 5]], [['major', 0, 3], ['banner', 0, 0]], { player: M('greatLocomotive') });
  t.memo.player.train = { ids: ['p0', 'p1'] };
  assert.ok(!Engine.canAction(t, 'player', 'greatLocomotive'));
});

test('batch F: with no relic of the batch, no rule of it fires and nothing is kept', () => {
  const s = hand([['major', 4, 2], ['runner', 4, 3], ['mine', 5, 2], ['banner', 5, 5]], [['colonel', 3, 2], ['banner', 0, 0]], {});
  s.turn = 'enemy';
  const ev = go(s, 'e0', 4, 2);
  const ids = BATCH.map(id => Engine.CATALOG_RELICS[id]);
  assert.deepEqual((ev.fired || []).filter(e => ids.indexOf(e.rule) >= 0), []);
  assert.deepEqual(bank(s), []);
});
