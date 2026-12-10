'use strict';
/* The revised relic catalog's evolutions, part E1 (docs/RELIC_CATALOG.md, Evolutions): the branches of the Mercy Ledger,
 * the Gamekeeper’s Tripwire, the Draft Wheel and the Engineer's Kit. Each is offered only as a master's evolution card while its base is held
 * with no evolution yet (js/run.js evolutionCard, Content.EVOLUTIONS), behind its own flag. With every flag off the card is
 * the Quarrymen’s Dynamite’s, on the same rooms, exactly as before. These tests check the rules as written; they do not show that a
 * branch is fun or balanced. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { Engine, hand, hidden, go, fired } = require('./helpers/catalog.js');
const Run = require('../js/run.js');
const C = require('../js/content.js');

const E1 = {
  book_of_pardons: ['mercy_ledger', 'bookOfPardons'], book_of_cowards: ['mercy_ledger', 'bookOfCowards'],
  listening_wire: ['tripwire', 'listeningWire'], wiremans_purse: ['tripwire', 'wiremansPurse'],
  peoples_muster: ['conscription', 'peoplesMuster'], chosen_muster: ['conscription', 'chosenMuster'],
  wandering_bastion: ['engineers_kit', 'wanderingBastion'], iron_bastion: ['engineers_kit', 'ironBastion'],
};
const B = (s, id) => Engine.byId(s, id);
const bank = s => (s.memo.player && s.memo.player.bank) || [];
const of = (s, src) => bank(s).filter(b => b.src === src);
// A side's mods with a flag's switch on, so the bank's J is held.
const M = (flag, k, more) => Object.assign({ [flag]: k == null ? 1 : k, ['xf_' + flag]: 1 }, more || {});
// A soldier that draws back from its first losing attack (the Deserter’s Discharge Paper gives every soldier one draw-back).
function coward(s, id) {
  const p = B(s, id);
  s.mods.player.immortalCoward = 1;
  p.withdrawFrom = Engine.withdrawSources(s, p);
  p.withdraws = p.withdrawFrom.length;
  return p;
}
const myTurn = s => { s.turn = 'player'; s.extra.player = null; s.movedThisTurn.player = []; };
function descent(relics, opts) {
  const run = Run.newRun(Object.assign({ seed: 7, start: 'grandarmy', flags: ['group:catalog'] }, opts || {}));
  run.act = 3;
  for (const id of relics || []) run.relics.push(id);
  return run;
}
// The rooms a card is due in, over a run of masters' rooms (a hash of the seed, the floor and the room).
function cards(run, n) {
  const out = [];
  for (let i = 0; i < (n || 60); i++) { run.pos = 'boss-' + i; out.push(Run.evolutionCard(run, false)); }
  return out;
}
const ids = card => card ? card.choices.map(c => c.id) : null;

/* ---------- The records ---------- */
test('E1: each branch has its base, its flag in the catalog group, an icon, a stack line and a mod default of 0', () => {
  for (const [id, [base, flag]] of Object.entries(E1)) {
    const R = C.RELICS[id];
    assert.ok(R, id);
    assert.equal(R.evolution, base, id);
    assert.equal(R.flag, flag, id);
    assert.equal(Engine.XFLAGS[flag].group, 'catalog', id);
    assert.equal(Engine.CATALOG_RELICS[id], flag, id);
    assert.ok(R.icon === 'r_' + id, id + ': its own icon');
    assert.equal(R.price, 0, id);
    assert.equal(typeof R.stack.line(3), 'string', id);
    assert.equal(R.stack.kind, 'add', id);
    for (const k of Object.keys(R.mods || {})) assert.equal(Engine.MOD_DEFAULTS[k], 0, id + ' ' + k);
    assert.ok(!/(once|twice|three times) (a|per|each) fight/i.test(R.text), id + ': no count a fight in its text');
    assert.ok(C.EVOLUTIONS[base].indexOf(id) >= 0, id + ' listed under its base');
  }
  assert.deepEqual(C.EVOLUTIONS.silver_dagger, ['red_fuse', 'black_powder'], 'the Quarrymen’s Dynamite’s branches as they were');
  for (const base of Object.keys(C.EVOLUTIONS)) assert.ok(C.RELICS[base], base + ' is a relic');
});

test('E1: a branch is never dealt by a pool, a trader, the fence, the Antiquary or an event, flags on or off', () => {
  for (const flags of [['classic'], ['group:catalog']]) {
    const run = descent(Object.values(E1).map(x => x[0]), { flags });
    run.act = 5;
    const pool = Run.relicPool(run);
    for (const id of Object.keys(E1)) assert.ok(pool.indexOf(id) < 0, id + ' in no pool');
    // The trader's stock, an event's relic and the fence's offers all draw through relicPool / relicOpen.
    for (const id of Object.keys(E1)) assert.equal(Run.relicOpen(run, C.RELICS[id]), false, id);
  }
  // The fence will not take one, as it will not take the Quarrymen’s Dynamite’s.
  const run = descent(['mercy_ledger', 'book_of_pardons'], { start: 'burglars' });
  for (const id of Object.keys(E1)) assert.equal(Run.sellWhy(run, id), 'An evolution stays with the descent.', id);
});

/* ---------- The offer ---------- */
test('E1: with every flag off, the card is the Quarrymen’s Dynamite’s on exactly the rooms it was, and no other base evolves', () => {
  // The classic rules (every flag off: they are base rules now, so the test names them off).
  const run = Run.newRun({ seed: 12, start: 'grandarmy', flags: ['classic'] });
  run.act = 4;
  for (const id of ['silver_dagger', 'mercy_ledger', 'tripwire', 'conscription', 'engineers_kit']) Run.giveRelic(run, id);
  // The rule as it was before part E1: one master in three by the seed, while the Quarrymen’s Dynamite is held unevolved.
  const before = pos => Engine.hashOf(run.rngState0, 'Dynamite evolution', run.act, pos) % 3 === 0 ? ['red_fuse', 'black_powder'] : null;
  let due = 0;
  for (let i = 0; i < 60; i++) {
    run.pos = 'boss-' + i;
    assert.deepEqual(ids(Run.evolutionCard(run, false)), before(run.pos), run.pos);
    if (before(run.pos)) due++;
  }
  assert.ok(due > 5, 'the card falls due');
  // Without the Quarrymen’s Dynamite, the flags off: never a card.
  const bare = Run.newRun({ seed: 12, start: 'grandarmy', flags: ['classic'] });
  bare.act = 4;
  for (const id of ['mercy_ledger', 'tripwire', 'conscription', 'engineers_kit']) Run.giveRelic(bare, id);
  assert.ok(cards(bare).every(c => c === null));
  // Before Floor III and when the legendary pity is owed: none.
  run.act = 2; assert.ok(cards(run).every(c => c === null));
  run.act = 4; run.pos = 'boss-0';
  assert.equal(Run.evolutionCard(run, true), null);
});

test('E1: a held base offers its two branches on the same rooms; with several bases one is chosen by a hash', () => {
  for (const [base, branches] of Object.entries(C.EVOLUTIONS).filter(([b]) => b !== 'silver_dagger')) {
    // A faction's branches are dealt only to its expedition (part E2: the Broken Spring's are the Works').
    const start = C.RELICS[branches[0]].party || 'grandarmy';
    const run = descent([base], { start });
    const got = cards(run).filter(Boolean);
    assert.ok(got.length > 5, base + ': the card falls due');
    for (const c of got) { assert.equal(c.evolution, true); assert.equal(c.kind, 'relic'); assert.deepEqual(ids(c), branches); }
    // Each branch's own flag: one flag off leaves the other alone on the card.
    const one = descent([base], { start, flags: ['-' + C.RELICS[branches[1]].flag] });
    assert.ok(cards(one).filter(Boolean).every(c => ids(c).join() === branches[0]));
  }
  // Several bases held: the same rooms as with one, a base chosen by a hash of the seed, the floor and the room, never
  // the run's stream (the stream is as it was after every draw).
  const run = descent(['silver_dagger', 'mercy_ledger', 'tripwire', 'conscription', 'engineers_kit']);
  const rng = JSON.stringify(run.rng);
  const got = cards(run);
  assert.equal(JSON.stringify(run.rng), rng, 'no draw from the run’s stream');
  assert.deepEqual(got.map(Boolean), cards(descent(['mercy_ledger'])).map(Boolean), 'the same rooms');
  const seen = new Set(got.filter(Boolean).map(c => C.RELICS[c.choices[0].id].evolution));
  assert.ok(seen.size >= 3, 'the base varies with the room: ' + [...seen].join(', '));
  assert.deepEqual(cards(descent(['silver_dagger', 'mercy_ledger', 'tripwire', 'conscription', 'engineers_kit'])).map(ids), got.map(ids), 'the same seed, the same cards');
});

test('E1: the branches exclude each other; a base evolved offers no more; the card survives a save and a load', () => {
  const run = descent(['tripwire', 'mercy_ledger']);
  let card = null;
  for (let i = 0; i < 60 && !card; i++) {
    run.pos = 'boss-' + i;
    const c = Run.evolutionCard(run, false);
    if (c && C.RELICS[c.choices[0].id].evolution === 'tripwire') card = c;
  }
  assert.ok(card, 'the Gamekeeper’s Tripwire card');
  run.screen = 'reward';
  run.pending = { mixedReward: true, options: [card] };
  const loaded = Run.sanitize(JSON.parse(JSON.stringify(run)));
  assert.equal(loaded.pending.options.length, 1);
  assert.equal(loaded.pending.options[0].evolution, true);
  assert.deepEqual(ids(loaded.pending.options[0]), ['listening_wire', 'wiremans_purse']);
  // Take the second branch from the loaded run.
  assert.ok(Run.chooseReward(loaded, 0, 1));
  assert.ok(loaded.relics.indexOf('wiremans_purse') >= 0 && loaded.relics.indexOf('listening_wire') < 0);
  assert.equal(Run.offerWhy(loaded, { kind: 'relic', id: 'listening_wire' }), 'The original relic must be held with no evolution yet.');
  // The Gamekeeper’s Tripwire offers no more; the Mercy Ledger still may.
  const left = cards(loaded).filter(Boolean);
  assert.ok(left.length && left.every(c => C.RELICS[c.choices[0].id].evolution === 'mercy_ledger'));
  // Without the base, a branch cannot be taken.
  const bare = descent([]);
  assert.equal(Run.offerWhy(bare, { kind: 'relic', id: 'book_of_pardons' }), 'The original relic must be held with no evolution yet.');
});

test('E1: a master’s spoils, classic and under the reward economy, carry the card first', () => {
  // Floor IV: no legendary pity owed (on Floor III the classic spoils hold the card back for it, as they did).
  const run = descent(['conscription']);
  run.act = 4;
  let i = 0;
  for (; i < 60; i++) { run.pos = 'boss-' + i; if (Run.evolutionCard(run, false)) break; }
  const spoils = Run.victorySpoils(run, 'boss');
  assert.deepEqual(ids(spoils[0]), ['peoples_muster', 'chosen_muster']);
  const eco = descent(['conscription'], { flags: ['group:catalog', 'rewardEconomy'] });
  eco.act = 4;
  eco.pos = run.pos;
  const out = Run.economySpoils(eco, 'boss');
  assert.deepEqual(ids(out[0]), ['peoples_muster', 'chosen_muster']);
  // A tactic card is a tactic (js/run.js tacticCard; docs/ENGINE_REWORK.md), never an evolution.
  assert.ok(out.slice(1).every(o => o.kind === 'tactic' ? !!C.TACTICS[o.id] : !o.evolution && !C.RELICS[o.id].evolution));
});

/* ---------- The Book of Pardons ---------- */
test('The Book of Pardons: each soldier’s first draw-back in a fight restores a sanity a copy, once a soldier', () => {
  for (const k of [1, 2]) {
    const s = hand([['major', 4, 2], ['sapper', 4, 3], ['banner', 5, 5]], [['captain', 3, 2], ['colonel', 3, 3], ['banner', 0, 0]], { player: M('bookOfPardons', k, { steel: 1 }) });
    coward(s, 'p0');
    const ev = go(s, 'p0', 3, 2);
    assert.equal(ev.attack.result, 'withdrew');
    const f = fired(ev, 'bookOfPardons');
    assert.equal(f.length, 1);
    assert.deepEqual(f[0].data, { kind: 'sanity', sanity: k });
    assert.deepEqual(s.memo.player.bookOfPardons, { p0: 1 });
    assert.equal(Engine.viewFor(s, 'enemy').memo.player.bookOfPardons, undefined, 'yours alone');
    // The same soldier again, by Steel: nothing more.
    myTurn(s);
    assert.ok(Engine.useAction(s, 'player', 'steel', null));
    const again = go(s, 'p0', 3, 2);
    assert.equal(again.attack.result, 'withdrew');
    assert.equal(fired(again, 'bookOfPardons').length, 0);
    // Another soldier's first: it pays.
    myTurn(s);
    coward(s, 'p1');
    assert.equal(fired(go(s, 'p1', 3, 3), 'bookOfPardons').length, 1);
  }
  // Not held, or a win, a loss: nothing.
  const t = hand([['major', 4, 2], ['banner', 5, 5]], [['captain', 3, 2], ['banner', 0, 0]], { player: {} });
  coward(t, 'p0');
  assert.equal(fired(go(t, 'p0', 3, 2), 'bookOfPardons').length, 0);
  const u = hand([['major', 4, 2], ['banner', 5, 5]], [['sapper', 3, 2], ['banner', 0, 0]], { player: M('bookOfPardons') });
  assert.equal(fired(go(u, 'p0', 3, 2), 'bookOfPardons').length, 0);
});

test('The Book of Pardons in a descent: the sanity is paid, and two fights of draw-backs teach an ability a copy', () => {
  for (const k of [1, 2]) {
    const relics = ['mercy_ledger'].concat(Array(k).fill('book_of_pardons'));
    const run = descent(relics);
    Run.enterNode(run, run.map.rows[0].find(x => x.kind === 'fight').id);
    assert.ok(Run.lockLineup(run), Run.lockWhy(run));
    const g = run.fight.game;
    assert.equal(g.mods.player.bookOfPardons, k);
    const p = g.pieces.find(q => q.owner === 'player' && q.unit && Engine.INFO[q.type].mover);
    const u = run.army.find(x => x.uid === p.unit);
    // The fight's entry pays through the catalog's purse.
    run.sanity = Math.max(0, run.maxSanity - 10);
    const before = run.sanity;
    Run.catalogPay(run, { fired: [{ rule: 'bookOfPardons', side: 'player', ids: [p.id], data: { kind: 'sanity', sanity: k } }] });
    assert.equal(run.sanity - before, k);
    const had = u.quirks.length;
    g.memo.player.bookOfPardons = { [p.id]: 1 };
    const sum = { quirks: [] };
    Run.catalogAfterFight(run, g, true, sum);
    assert.equal(u.quirks.length, had, 'one fight: nothing yet');
    assert.equal(u.dev.pardons, 1);
    Run.catalogAfterFight(run, g, false, sum);
    assert.equal(u.dev.pardons, 0, 'the count begins again');
    assert.ok(u.quirks.length > had && u.quirks.length <= had + k, 'an ability a copy, where one fits');
    assert.ok(sum.quirks.every(x => x.by === 'bookOfPardons'));
  }
});

/* ---------- The Book of Cowards ---------- */
// A draw-back by Steel (the Deserter’s Discharge Paper’s would mark its own rank lower).
function steelBack(s, id, r, c) {
  myTurn(s);
  assert.ok(Engine.useAction(s, 'player', 'steel', null));
  const ev = go(s, id, r, c);
  assert.equal(ev.attack.result, 'withdrew');
  return ev;
}
test('The Book of Cowards: a soldier’s first draw-back makes it fight two ranks higher a copy for the rest of the fight', () => {
  for (const k of [1, 2]) {
    const s = hand([['major', 4, 2], ['banner', 5, 5]], [['captain', 3, 2], ['colonel', 4, 1], ['banner', 0, 0]], { player: M('bookOfCowards', k, { steel: 1 }) });
    const ev = steelBack(s, 'p0', 3, 2);
    assert.deepEqual(fired(ev, 'bookOfCowards')[0].data, { ranks: 2 * k });
    assert.equal(B(s, 'p0').combatMark.cowardsBook, 2 * k);
    assert.equal(Engine.catalogMarks(B(s, 'p0')), 2 * k);
    // A 4 that drew back now beats a 5.
    myTurn(s);
    assert.equal(go(s, 'p0', 4, 1).attack.result, 'attacker');
  }
  // Without it, the 4 still loses to the 5.
  const t = hand([['major', 4, 2], ['banner', 5, 5]], [['captain', 3, 2], ['colonel', 4, 1], ['banner', 0, 0]], { player: { steel: 1 } });
  steelBack(t, 'p0', 3, 2);
  myTurn(t);
  assert.equal(go(t, 'p0', 4, 1).attack.result, 'defender');
  // A second draw-back adds nothing (the second by the Deserter’s Discharge Paper, whose own mark is a rank lower).
  const u = hand([['major', 4, 2], ['banner', 5, 5]], [['warlord', 3, 2], ['banner', 0, 0]], { player: M('bookOfCowards', 1, { steel: 1 }) });
  steelBack(u, 'p0', 3, 2);
  myTurn(u);
  coward(u, 'p0');
  const ev = go(u, 'p0', 3, 2);
  assert.equal(ev.attack.result, 'withdrew');
  assert.equal(fired(ev, 'bookOfCowards').length, 0);
  assert.equal(B(u, 'p0').combatMark.cowardsBook, 2);
});

/* ---------- The Gamekeeper’s Tripwire’s branches ---------- */
// A horror attacks a trap of yours and is destroyed; three hidden horrors stand at distances 1, 3 and 6 from the square
// it came from (3, 2).
function trapped(mods) {
  const s = hand([['mine', 4, 2], ['banner', 5, 5]],
    [['major', 3, 2], ['runner', 2, 2, hidden], ['colonel', 1, 3, hidden], ['captain', 0, 5, hidden], ['banner', 0, 0, hidden]], { player: mods });
  s.turn = 'enemy';
  const ev = go(s, 'e0', 4, 2);
  assert.equal(ev.attack.result, 'defender');
  return { s, ev };
}
test('The Listening Wire: a trap that destroys its attacker shows the two hidden horrors a copy that move nearest', () => {
  const { s, ev } = trapped({ tripwire: 1, listeningWire: 1 });
  const f = fired(ev, 'listeningWire');
  assert.equal(f.length, 1);
  assert.deepEqual(f[0].ids, ['p0', 'e1', 'e2']);
  assert.ok(B(s, 'e1').revealed && B(s, 'e2').revealed && !B(s, 'e3').revealed && !B(s, 'e4').revealed, 'the nearest two movers; never the Volume');
  assert.equal(fired(ev, 'tripwire').length, 1, 'The Gamekeeper’s Tripwire’s own comparison stands');
  // Two copies: four, of the three there are.
  const two = trapped({ tripwire: 1, listeningWire: 2 });
  assert.deepEqual(fired(two.ev, 'listeningWire')[0].ids, ['p0', 'e1', 'e2', 'e3']);
  // Without the Gamekeeper’s Tripwire held, or without the branch: nothing shown.
  assert.equal(fired(trapped({ listeningWire: 1 }).ev, 'listeningWire').length, 0);
  const plain = trapped({ tripwire: 1 });
  assert.equal(fired(plain.ev, 'listeningWire').length, 0);
  assert.ok(!B(plain.s, 'e1').revealed && !B(plain.s, 'e2').revealed);
});

test('The Wireman’s Purse: a trap that destroys its attacker pays 8 silver a copy, through the descent’s purse', () => {
  for (const k of [1, 3]) {
    const { ev } = trapped({ tripwire: 1, wiremansPurse: k });
    const f = fired(ev, 'wiremansPurse');
    assert.equal(f.length, 1);
    assert.equal(f[0].data.silver, 8 * k);
    const run = descent(['tripwire', 'wiremans_purse']);
    const before = run.silver;
    Run.catalogPay(run, { fired: f.map(e => Object.assign({}, e, { side: 'player', data: Object.assign({}, e.data) })) });
    assert.equal(run.silver - before, 8 * k);
  }
  assert.equal(fired(trapped({ wiremansPurse: 1 }).ev, 'wiremansPurse').length, 0, 'not without the Gamekeeper’s Tripwire');
  // A trap you attack with is no trap kill: a horror falling to your attack pays nothing.
  const s = hand([['major', 4, 2], ['banner', 5, 5]], [['runner', 3, 2], ['banner', 0, 0]], { player: { tripwire: 1, wiremansPurse: 1 } });
  assert.equal(fired(go(s, 'p0', 3, 2), 'wiremansPurse').length, 0);
});

/* ---------- The Draft Wheel’s branches ---------- */
// Two of yours lie fallen (a 1 and another 1); your 2 attacks a captain and falls: The Draft Wheel’s third fall.
function third(mods, memo) {
  const s = hand([['runner', 4, 3], ['martyr', 3, 0, { alive: false }], ['assassin', 2, 0, { alive: false }], ['banner', 5, 5]],
    [['captain', 3, 3], ['banner', 0, 0]], { player: mods });
  s.memo.player = Object.assign(s.memo.player || {}, { conscription: { falls: 2 } }, memo || {});
  const ev = go(s, 'p0', 3, 3);
  assert.equal(ev.attack.result, 'defender');
  return { s, ev };
}
test('The Spare Slips: each conscript stands up with the next lowest of your fallen 1s and 2s, a copy each', () => {
  const plain = third({ conscription: 1 });
  assert.deepEqual(fired(plain.ev, 'conscription').map(e => e.ids[0]), ['p1']);
  assert.ok(B(plain.s, 'p1').alive && !B(plain.s, 'p2').alive && !B(plain.s, 'p0').alive);
  const one = third({ conscription: 1, peoplesMuster: 1 });
  assert.deepEqual(fired(one.ev, 'conscription').map(e => e.ids[0]), ['p1']);
  assert.deepEqual(fired(one.ev, 'peoplesMuster').map(e => e.ids[0]), ['p2']);
  assert.ok(B(one.s, 'p1').alive && B(one.s, 'p2').alive && !B(one.s, 'p0').alive);
  assert.ok(B(one.s, 'p2').revealed && B(one.s, 'p2').r === 5, 'face up on your back row');
  assert.equal(one.s.memo.player.conscription.owed, 0, 'a muster’s soldier is owed nothing');
  // Two copies: the 2 that just fell stands up as well.
  const two = third({ conscription: 1, peoplesMuster: 2 });
  assert.deepEqual(fired(two.ev, 'peoplesMuster').map(e => e.ids[0]), ['p2', 'p0']);
  assert.ok(['p0', 'p1', 'p2'].every(id => B(two.s, id).alive));
  // Without the Draft Wheel, nothing stands up.
  const none = third({ peoplesMuster: 1 });
  assert.equal(fired(none.ev, 'peoplesMuster').length, 0);
  assert.ok(!B(none.s, 'p1').alive);
  // No room on the back row: the muster waits for none.
  const full = hand([['runner', 4, 3], ['martyr', 3, 0, { alive: false }], ['assassin', 2, 0, { alive: false }], ['banner', 5, 5],
    ['mine', 5, 0], ['mine', 5, 1], ['mine', 5, 2], ['mine', 5, 3]], [['captain', 3, 3], ['banner', 0, 0]], { player: { conscription: 1, peoplesMuster: 1 } });
  full.memo.player = Object.assign(full.memo.player || {}, { conscription: { falls: 2 } });
  const ev = go(full, 'p0', 3, 3);
  assert.equal(fired(ev, 'conscription').length, 1);
  assert.equal(fired(ev, 'peoplesMuster').length, 0);
});

test('The Picked Slips: a conscript holds the abilities planned for it for the fight, and keeps a free step a copy', () => {
  const { s, ev } = third(M('chosenMuster', 1, { conscription: 1 }), { chosenMuster: { p1: ['wary'], p2: ['wary'] } });
  const f = fired(ev, 'chosenMuster');
  assert.equal(f.length, 1);
  assert.deepEqual(f[0].ids, ['p1']);
  assert.deepEqual(B(s, 'p1').quirks, ['wary']);
  assert.deepEqual(s.memo.player.lent, { p1: ['wary'] });
  assert.deepEqual(s.memo.player.chosenMuster, { p2: ['wary'] }, 'the plan spent for the one stood up');
  assert.deepEqual(of(s, 'chosenMuster').map(b => [b.type, b.by, b.free]), [['step', 'p1', true]]);
  const view = Engine.viewFor(s, 'enemy').memo.player;
  assert.ok(view.chosenMuster === undefined && view.lent === undefined && view.bank === undefined, 'the plan, the loan and the step are yours alone');
  // The step is drawn on your turn: one square, and the turn's move is left.
  myTurn(s);
  const ts = Engine.ACTIONS.drawBanked.targets(Engine.viewFor(s, 'player'), 'player').filter(t => t.src === 'chosenMuster');
  assert.ok(ts.length, 'a step to an empty square');
  const at = [B(s, 'p1').r, B(s, 'p1').c];
  assert.ok(Engine.useAction(s, 'player', 'drawBanked', ts[0]));
  assert.notDeepEqual([B(s, 'p1').r, B(s, 'p1').c], at);
  assert.equal(s.turn, 'player');
  assert.equal(of(s, 'chosenMuster').length, 0);
  // Two copies: two abilities and two steps.
  const two = third(M('chosenMuster', 2, { conscription: 1 }), { chosenMuster: { p1: ['wary', 'steady'] } });
  assert.deepEqual(B(two.s, 'p1').quirks, ['wary', 'steady']);
  assert.deepEqual(of(two.s, 'chosenMuster').map(b => b.n), [2]);
  // Without the Draft Wheel, or without the branch: nothing lent, nothing kept.
  const none = third(M('chosenMuster', 1), { chosenMuster: { p1: ['wary'] } });
  assert.equal(fired(none.ev, 'chosenMuster').length, 0);
  const plain = third({ conscription: 1 }, { chosenMuster: { p1: ['wary'] } });
  assert.deepEqual(B(plain.s, 'p1').quirks, []);
  assert.equal(of(plain.s, 'chosenMuster').length, 0);
});

test('The Picked Slips in a descent: the plan is drawn as the fight starts for the 1s and 2s fielded, and only while held', () => {
  const run = descent(['conscription', 'chosen_muster']);
  Run.enterNode(run, run.map.rows[0].find(x => x.kind === 'fight').id);
  assert.ok(Run.beginFight(run));
  const g = run.fight.game;
  const low = g.pieces.filter(p => p.owner === 'player' && Engine.INFO[p.type].mover && Engine.INFO[p.type].rank <= 2).map(p => p.id).sort();
  const plan = g.memo.player.chosenMuster || {};
  assert.ok(Object.keys(plan).length, 'a plan');
  assert.ok(Object.keys(plan).every(id => low.indexOf(id) >= 0), 'for the 1s and 2s only');
  for (const [id, qs] of Object.entries(plan)) {
    assert.equal(qs.length, 1, 'an ability a copy');
    assert.ok(C.QUIRKS[qs[0]], qs[0]);
    assert.ok(B(g, id).quirks.indexOf(qs[0]) < 0, 'held only once it stands up');
  }
  // Without the Draft Wheel the plan is not drawn, and the run's stream is spent as before.
  const bare = descent(['chosen_muster']);
  Run.enterNode(bare, bare.map.rows[0].find(x => x.kind === 'fight').id);
  assert.ok(Run.beginFight(bare));
  assert.equal((bare.fight.game.memo.player || {}).chosenMuster, undefined);
});

/* ---------- The Engineer's Kit's branches ---------- */
test('The Engineer’s Wheeled Gabion: the Kit has as many uses again a copy, and these come first and leave the turn’s move', () => {
  for (const k of [1, 2]) {
    const s = hand([['sapper', 4, 3], ['major', 4, 0], ['banner', 5, 5]], [['captain', 1, 3], ['banner', 0, 0]], { player: { fortify: 1, wanderingBastion: k } });
    assert.equal(s.uses.player.fortify, 1 + k);
    assert.equal(Engine.bastionFree(s, 'player'), k);
    for (let i = 0; i < k; i++) {
      const raise = i % 2 === 0;
      const ev = Engine.useAction(s, 'player', 'fortify', { by: 'p0', r: 3, c: 3, raise });
      assert.ok(ev, 'free use ' + (i + 1));
      assert.equal(ev.keptTurn, true);
      assert.equal(s.turn, 'player');
      assert.equal(fired(ev, 'fortify')[0].data.free, true);
      assert.match(C.firedText(fired(ev, 'fortify')[0], 'player', s), /Engineer’s Wheeled Gabion/);
    }
    assert.equal(s.memo.player.bastion, k);
    assert.equal(Engine.bastionFree(s, 'player'), 0);
    // The Kit's own use, after: the turn passes as it always did.
    const last = Engine.useAction(s, 'player', 'fortify', { by: 'p0', r: 3, c: 3, raise: k % 2 === 0 });
    assert.ok(last);
    assert.ok(!last.keptTurn);
    assert.equal(fired(last, 'fortify')[0].data.free, undefined);
    assert.equal(s.turn, 'enemy');
    assert.equal(s.uses.player.fortify, 0);
  }
  // Without the Kit, the branch gives nothing.
  const t = hand([['sapper', 4, 3], ['banner', 5, 5]], [['captain', 1, 3], ['banner', 0, 0]], { player: { wanderingBastion: 1 } });
  assert.equal(t.uses.player.fortify || 0, 0);
  assert.equal(Engine.useAction(t, 'player', 'fortify', { by: 'p0', r: 3, c: 3, raise: true }), null);
  // The Kit alone: as before, one use that passes the turn.
  const u = hand([['sapper', 4, 3], ['banner', 5, 5]], [['captain', 1, 3], ['banner', 0, 0]], { player: { fortify: 1 } });
  assert.equal(u.uses.player.fortify, 1);
  const ev = Engine.useAction(u, 'player', 'fortify', { by: 'p0', r: 3, c: 3, raise: true });
  assert.ok(!ev.keptTurn && u.turn === 'enemy');
  assert.equal(fired(ev, 'fortify')[0].data.free, undefined);
});

test('The Engineer’s Iron Mantlet: a soldier attacked beside a barricade your Kit raised fights two ranks higher a copy; never attacking', () => {
  // Your 3 at (4, 3) raises a barricade at (3, 3), beside your 4 at (3, 2); a horror 6 attacks the 4. (3, 1) beside it is a
  // lake of the board's own.
  const at = (mods, raise) => {
    const s = hand([['sapper', 4, 3], ['major', 3, 2], ['banner', 5, 5]], [['captain', 2, 2], ['banner', 0, 0]], { player: Object.assign({ fortify: 1 }, mods) });
    if (raise) assert.ok(Engine.useAction(s, 'player', 'fortify', { by: 'p0', r: 3, c: 3, raise: true }));
    s.turn = 'enemy'; s.extra.enemy = null; s.movedThisTurn.enemy = [];
    return go(s, 'e0', 3, 2).attack.result;
  };
  assert.equal(at({}, true), 'attacker', 'a 6 beats a 4 behind a barricade without the branch');
  assert.equal(at({ ironBastion: 1 }, false), 'attacker', 'a lake of the board’s own gives nothing');
  assert.equal(at({ ironBastion: 1 }, true), 'both', 'two ranks: a tie');
  assert.equal(at({ ironBastion: 2 }, true), 'defender', 'four ranks: it holds');
  // Attacking from beside the barricade: no ranks.
  const s = hand([['sapper', 4, 3], ['major', 3, 2], ['banner', 5, 5]], [['captain', 2, 2], ['banner', 0, 0]], { player: { fortify: 1, ironBastion: 2 } });
  assert.ok(Engine.useAction(s, 'player', 'fortify', { by: 'p0', r: 3, c: 3, raise: true }));
  myTurn(s);
  assert.equal(go(s, 'p1', 2, 2).attack.result, 'defender');
  // The barricade cleared: no ranks.
  const t = hand([['sapper', 4, 3], ['major', 3, 2], ['banner', 5, 5]], [['captain', 2, 2], ['banner', 0, 0]], { player: { fortify: 2, ironBastion: 2 } });
  assert.ok(Engine.useAction(t, 'player', 'fortify', { by: 'p0', r: 3, c: 3, raise: true }));
  myTurn(t);
  assert.ok(Engine.useAction(t, 'player', 'fortify', { by: 'p0', r: 3, c: 3, raise: false }));
  t.turn = 'enemy'; t.extra.enemy = null; t.movedThisTurn.enemy = [];
  assert.equal(go(t, 'e0', 3, 2).attack.result, 'attacker');
});

test('E1: with no branch held every rule is quiet, and each branch reads only its own copies', () => {
  const s = hand([['major', 4, 2], ['banner', 5, 5]], [['captain', 3, 2], ['banner', 0, 0]], { player: {} });
  for (const k of ['bookOfPardons', 'bookOfCowards', 'listeningWire', 'wiremansPurse', 'peoplesMuster', 'chosenMuster', 'wanderingBastion', 'ironBastion']) {
    assert.equal(s.mods.player[k], 0, k);
    assert.equal(Engine.copies(s.mods.player, k), 0, k);
  }
  // The relics' effects: one copy each sets its own mod to 1; the Twin Glass doubles a branch as any relic.
  for (const [id, [, flag]] of Object.entries(E1)) {
    assert.equal(C.relicEffects([id], 'grandarmy').mods[flag], 1, id);
    assert.equal(C.relicEffects([id, id], 'grandarmy').mods[flag], 2, id);
    assert.equal(C.relicEffects([id, 'twin_glass'], 'grandarmy').mods[flag], 2, id + ' with the Twin Glass');
  }
});
