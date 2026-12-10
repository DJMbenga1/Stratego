'use strict';
/* The revised relic catalog, batch I5 (docs/RELIC_CATALOG.md): the Alienist's Asylum's faction relics. The Unfinished
 * Casebook reads the Restraint and the Night Nurse’s Report; the Leather Restraints and the Day-Room Clock add uses to
 * the Restraint and the Seize; the Doctor's Thesis writes credit from identifications that the run spends on the Seize,
 * Committal and the Night Nurse’s Report; the Admission Ledger gives back what admission cost; the Clawed Case File reads the
 * kills of the horrors you admitted. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { Engine, hand, mine, fired, fireOn } = require('./helpers/catalog.js');
const Run = require('../js/run.js');
const C = require('../js/content.js');

// The Unfinished Casebook and the Day-Room Clock merged into the Leather Restraints, the Doctor's Thesis and the Clawed Case
// File into the Admission Ledger (the relic audit, part 5b); their rules' keys stay in KEYS.
const BATCH = ['admission_ledger', 'leather_restraints', 'collective_delusion'];
const KEYS = ['unfinishedCasebook', 'admissionLedger', 'leatherRestraints', 'lucidInterval', 'doctorsThesis', 'reversalDiagnosis', 'collectiveDelusion'];
const byId = (s, id) => s.pieces.find(p => p.id === id);
const again = s => { s.turn = 'player'; s.extra.player = null; s.movedThisTurn.player = []; };
const act = (s, id, t) => { again(s); return Engine.useAction(s, 'player', id, t === undefined ? null : t); };
const HIDDEN = { revealed: false, seen: null };
const low = s => { s.sanity = { n: 10, max: 40 }; return s; };

function descent(relics, start, seed, flags) {
  const run = Run.newRun({ seed: seed || 33, start: start || 'asylum', flags: flags === undefined ? ['group:catalog'] : flags });
  run.act = 3; run.newFloor = false;
  for (const id of relics || []) run.relics.push(id);
  return run;
}
function fight(run) {
  run.map.rows[0][0].kind = 'fight';
  Run.enterNode(run, run.map.rows[0][0].id);
  Run.lockLineup(run); Run.beginFight(run);
  return run.fight.game;
}
// A descent's fight with a hand-set board in its place, so Run.useAction and Run.playerMove run as they do in play.
// The horrors shown on the hand-set board were known as the fight began (none counts as identified).
function runOn(relics, player, enemy, mods, sanityNow) {
  const run = descent(relics);
  fight(run);
  run.fight.game = hand(player, enemy, { player: mods });
  for (const p of run.fight.game.pieces) if (p.owner === 'enemy' && p.revealed) p.seen = 'start';
  run.sanity = sanityNow; Run.sanity(run, 0);
  return run;
}

test('batch I5: every relic has its flag, icon, stack line and mod defaults, and is dealt only to the Asylum with its flag', () => {
  for (const id of BATCH) {
    const R = C.RELICS[id];
    assert.ok(R && R.flag && Engine.XFLAGS[R.flag].group === 'catalog', id);
    assert.equal(Engine.CATALOG_RELICS[id], R.flag);
    assert.equal(Engine.XFLAGS[R.flag].batch, 'I5');
    assert.equal(R.party, 'asylum', id);
    assert.ok(R.icon && R.icon !== 'r_unknown' && typeof R.stack.line(2) === 'string', id);
    for (const k of Object.keys(R.mods || {})) assert.equal(typeof Engine.MOD_DEFAULTS[k], 'number', id + ' ' + k);
    assert.ok(!/(once|twice|three times) (a|per) fight/i.test(R.text), id);
  }
  const a = Run.relicPool(descent([])), ga = Run.relicPool(descent([], 'grandarmy'));
  for (const id of BATCH) assert.ok(a.indexOf(id) >= 0 && ga.indexOf(id) < 0, id);
  // Under the classic rules none is dealt; in the base game each waits for its own flag (named off, it is not dealt).
  assert.deepEqual(Run.relicPool(Run.newRun({ seed: 3, start: 'asylum', flags: ['classic'] })).filter(id => BATCH.indexOf(id) >= 0), [], 'the classic rules: none dealt');
  for (const id of BATCH) {
    const off = descent([], C.RELICS[id].party);
    Run.setFlags(off, ['-' + C.RELICS[id].flag]);
    assert.ok(Run.relicPool(off).indexOf(id) < 0, id + ' is not dealt with its own flag off');
  }
  // Flags off: the records give nothing.
  const off = C.relicEffects(BATCH, 'asylum', {});
  for (const k of KEYS) assert.ok(!off.mods[k] && !off.run[k], k);
});

/* ---------- The Unfinished Casebook ---------- */
// e0 a shown captain at (2,2); hidden horrors at one, two and five squares from it; a hidden trap at one.
const WARD = () => [['major', 3, 2], ['captain', 2, 3], ['colonel', 4, 0], ['banner', 5, 5]];
const PATIENTS = () => [['captain', 2, 2], ['runner', 1, 2, HIDDEN], ['major', 0, 2, HIDDEN], ['seer', 0, 5, HIDDEN], ['mine', 1, 1, HIDDEN], ['banner', 0, 0, HIDDEN]];
test('The Unfinished Casebook: the first restraint in each fight shows the two hidden horrors that move nearest the one restrained', () => {
  const s = hand(WARD(), PATIENTS(), { player: { restraint: true, leatherRestraints: 1, unfinishedCasebook: 1 } });
  assert.equal(s.uses.player.restraint, 2);
  const ev = act(s, 'restraint', 'e0');
  const cb = fired(ev, 'unfinishedCasebook');
  assert.equal(cb.length, 1);
  assert.deepEqual(cb[0].ids, ['e0', 'e1', 'e2']);
  assert.equal(cb[0].data.n, 2);
  assert.ok(byId(s, 'e1').revealed && byId(s, 'e2').revealed, 'the nearest two shown');
  assert.ok(!byId(s, 'e3').revealed && !byId(s, 'e4').revealed, 'the far one and the trap stay hidden');
  assert.equal(s.memo.player.casebook, 1);
  assert.ok(Engine.casebookRead(s, 'player', 'restraint'));
  // The second restraint in the fight shows nothing more.
  const ev2 = act(s, 'restraint', 'e1');
  assert.equal(fired(ev2, 'unfinishedCasebook').length, 0);
  assert.ok(!byId(s, 'e3').revealed);
  // The horrors' view holds none of it.
  const v = Engine.viewFor(s, 'enemy');
  assert.equal(v.memo.player.casebook, undefined);
  assert.equal(v.memo.player.casebookShown, undefined);
});

test('The Unfinished Casebook: two copies read the first two restraints; without it a restraint shows nothing', () => {
  const s = hand(WARD(), PATIENTS(), { player: { restraint: true, leatherRestraints: 1, unfinishedCasebook: 2 } });
  assert.equal(fired(act(s, 'restraint', 'e0'), 'unfinishedCasebook').length, 1);
  const ev = act(s, 'restraint', 'e1');
  const cb = fired(ev, 'unfinishedCasebook');
  assert.equal(cb.length, 1, 'the second copy reads the second restraint');
  assert.ok(byId(s, 'e3').revealed, 'the last hidden horror that moves');
  assert.equal(s.memo.player.casebook, 2);
  const plain = hand(WARD(), PATIENTS(), { player: { restraint: true } });
  const ev0 = act(plain, 'restraint', 'e0');
  assert.equal(fired(ev0, 'unfinishedCasebook').length, 0);
  assert.ok(!byId(plain, 'e1').revealed && !byId(plain, 'e2').revealed);
  assert.equal(Engine.casebookRead(plain, 'player', 'restraint'), false);
});

test('The Unfinished Casebook: a restraint that showed horrors is reconnaissance for Clinical Insight; one that showed none is not', () => {
  const bank = s => ((s.memo.player && s.memo.player.bank) || []).filter(x => x.src === 'clinicalInsight');
  const s = hand(WARD(), PATIENTS(), { player: { restraint: true, unfinishedCasebook: 1, xf_clinicalInsight: 1 } });
  fireOn(s, 'fightStart', { side: 'player' });
  act(s, 'restraint', 'e0');
  assert.equal(bank(s).length, 1, 'a step kept');
  const plain = hand(WARD(), PATIENTS(), { player: { restraint: true, xf_clinicalInsight: 1 } });
  fireOn(plain, 'fightStart', { side: 'player' });
  act(plain, 'restraint', 'e0');
  assert.equal(bank(plain).length, 0);
});

/* ---------- The Leather Restraints and the Day-Room Clock ---------- */
test('The Leather Restraints: one more Restraint in each fight a copy; nothing without the Restraint', () => {
  assert.equal(hand(WARD(), PATIENTS(), { player: { restraint: true } }).uses.player.restraint, 1);
  assert.equal(hand(WARD(), PATIENTS(), { player: { restraint: true, leatherRestraints: 1 } }).uses.player.restraint, 2);
  assert.equal(hand(WARD(), PATIENTS(), { player: { restraint: true, leatherRestraints: 3 } }).uses.player.restraint, 4);
  assert.ok(!hand(WARD(), PATIENTS(), { player: { leatherRestraints: 2 } }).uses.player.restraint);
  // Each use restrains as the first does.
  const s = hand(WARD(), [['captain', 2, 2], ['runner', 1, 2], ['banner', 0, 0]], { player: { restraint: true, leatherRestraints: 1 } });
  assert.ok(act(s, 'restraint', 'e0'));
  assert.ok(act(s, 'restraint', 'e1'));
  assert.ok(Engine.heldNow(s, byId(s, 'e0')) && Engine.heldNow(s, byId(s, 'e1')));
  assert.equal(Engine.canAction(s, 'player', 'restraint'), false, 'spent');
});

test('The Day-Room Clock: one more Seize in each fight a copy, still only under half your sanity; nothing without the Seize', () => {
  const S = () => [['major', 4, 2], ['banner', 5, 5]];
  const F = () => [['runner', 1, 2], ['banner', 0, 0]];
  assert.equal(hand(S(), F(), { player: { seize: true } }).uses.player.seize, 1);
  assert.equal(hand(S(), F(), { player: { seize: true, lucidInterval: 1 } }).uses.player.seize, 2);
  assert.equal(hand(S(), F(), { player: { seize: true, lucidInterval: 2 } }).uses.player.seize, 3);
  assert.ok(!hand(S(), F(), { player: { lucidInterval: 1 } }).uses.player.seize);
  const high = hand(S(), F(), { player: { seize: true, lucidInterval: 1 } });
  high.sanity = { n: 30, max: 40 };
  assert.equal(Engine.ACTIONS.seize.canUse(Engine.viewFor(high, 'player'), 'player'), false, 'not at half or above');
  const lowS = low(hand(S(), F(), { player: { seize: true, lucidInterval: 1 } }));
  assert.equal(Engine.ACTIONS.seize.canUse(Engine.viewFor(lowS, 'player'), 'player'), true);
});

/* ---------- The Doctor's Thesis ---------- */
test('The Doctor’s Thesis: every two horrors identified write 2 sanity of credit a copy, each horror counted once, yours alone', () => {
  const F = () => [['runner', 1, 2, HIDDEN], ['major', 0, 2, HIDDEN], ['seer', 0, 5, HIDDEN], ['banner', 0, 0, HIDDEN]];
  const s = hand([['major', 4, 2], ['banner', 5, 5]], F(), { player: { doctorsThesis: 1 } });
  s.facts.player.e0 = Engine.TYPES.filter(t => t !== 'runner');
  assert.equal(fired(fireOn(s, 'turnEnd', { side: 'player' }), 'doctorsThesis').length, 0, 'one is no pair');
  assert.deepEqual(s.memo.player.doctorsThesis, { ids: ['e0'], credit: 0 });
  s.facts.player.e1 = Engine.TYPES.filter(t => t !== 'major');
  const ev = fireOn(s, 'turnEnd', { side: 'player' });
  assert.deepEqual(fired(ev, 'doctorsThesis').map(e => e.data), [{ kind: 'credit', credit: 2 }]);
  assert.equal(fired(ev, 'doctorsThesis')[0].seen, 'owner');
  // Seen again, nothing more.
  assert.equal(fired(fireOn(s, 'turnEnd', { side: 'player' }), 'doctorsThesis').length, 0);
  assert.equal(s.memo.player.doctorsThesis.credit, 2);
  assert.equal(Engine.viewFor(s, 'enemy').memo.player.doctorsThesis, undefined);
  // Two copies: 4 a pair.
  const two = hand([['major', 4, 2], ['banner', 5, 5]], F(), { player: { doctorsThesis: 2 } });
  two.facts.player.e0 = Engine.TYPES.filter(t => t !== 'runner');
  two.facts.player.e1 = Engine.TYPES.filter(t => t !== 'major');
  fireOn(two, 'turnEnd', { side: 'player' });
  assert.equal(two.memo.player.doctorsThesis.credit, 4);
  // Without it: nothing written.
  const none = hand([['major', 4, 2], ['banner', 5, 5]], F(), {});
  none.facts.player.e0 = Engine.TYPES.filter(t => t !== 'runner');
  none.facts.player.e1 = Engine.TYPES.filter(t => t !== 'major');
  fireOn(none, 'turnEnd', { side: 'player' });
  assert.equal(none.memo.player.doctorsThesis, undefined);
});

/* ---------- The Night Nurse’s Report ---------- */
// e0 a shown runner with two of yours beside it; e1 shown with one; e2 hidden with two; e3 a shown trap with two.
const CIRCLE = () => [['major', 3, 2], ['captain', 2, 3], ['colonel', 1, 5], ['sapper', 0, 4], ['runner', 4, 5], ['banner', 5, 5]];
const DREAMERS = () => [['runner', 2, 2], ['seer', 1, 3], ['major', 0, 5, HIDDEN], ['mine', 3, 5], ['banner', 0, 0], ['seer', 1, 0, HIDDEN]];
test('The Night Nurse’s Report: under half your sanity it restrains every shown horror that moves with two of yours beside it', () => {
  const s = low(hand(CIRCLE(), DREAMERS(), { player: { collectiveDelusion: 1 } }));
  assert.equal(s.uses.player.collectiveDelusion, 1);
  // e1 (1,3) has the captain (2,3) beside it and none other; e2 hidden; e3 a trap.
  assert.deepEqual(Engine.delusionTargets(s, 'player'), ['e0']);
  byId(s, 'e1').r = 1; byId(s, 'e1').c = 4;   // the colonel (1,5) and the sapper (0,4) beside it now
  assert.deepEqual(Engine.delusionTargets(s, 'player'), ['e0', 'e1']);
  const ev = act(s, 'collectiveDelusion');
  assert.ok(ev);
  const d = fired(ev, 'collectiveDelusion');
  assert.deepEqual(d.map(e => e.ids), [['e0', 'e1']]);
  assert.equal(d[0].data.n, 2);
  assert.ok(Engine.heldNow(s, byId(s, 'e0')) && Engine.heldNow(s, byId(s, 'e1')));
  assert.ok(!byId(s, 'e2').heldLoss && !byId(s, 'e3').heldLoss);
  assert.equal(Engine.movesFor(s, byId(s, 'e0')).length, 0, 'strapped down');
  assert.equal(s.uses.player.collectiveDelusion, 0);
  assert.equal(Engine.canAction(s, 'player', 'collectiveDelusion'), false, 'spent');
  // A horror already held is not restrained again.
  const t = low(hand(CIRCLE(), DREAMERS(), { player: { collectiveDelusion: 2, restraint: true } }));
  act(t, 'restraint', 'e0');
  assert.deepEqual(Engine.delusionTargets(t, 'player'), []);
  assert.equal(Engine.canAction(t, 'player', 'collectiveDelusion'), false, 'no target');
});

test('The Night Nurse’s Report: not at half your sanity or above, nor with no sanity known; two copies, two uses; it holds until a loss', () => {
  const high = hand(CIRCLE(), DREAMERS(), { player: { collectiveDelusion: 1 } });
  assert.equal(Engine.canAction(high, 'player', 'collectiveDelusion'), false, 'no sanity known');
  high.sanity = { n: 20, max: 40 };
  assert.equal(Engine.canAction(high, 'player', 'collectiveDelusion'), false, 'at half');
  high.sanity = { n: 19, max: 40 };
  again(high);
  assert.equal(Engine.canAction(high, 'player', 'collectiveDelusion'), true, 'under half');
  const two = low(hand(CIRCLE(), DREAMERS(), { player: { collectiveDelusion: 2 } }));
  assert.equal(two.uses.player.collectiveDelusion, 2);
  assert.ok(act(two, 'collectiveDelusion'));
  assert.equal(two.uses.player.collectiveDelusion, 1);
  // The horrors lose a piece: the hold lifts, as the Restraint's does.
  const e0 = byId(two, 'e0');
  assert.ok(Engine.heldNow(two, e0));
  byId(two, 'e5').alive = false;
  assert.ok(!Engine.heldNow(two, e0), 'their army lost a piece');
  // The horrors hold no Night Nurse’s Report.
  assert.ok(!two.uses.enemy.collectiveDelusion);
  assert.equal(Engine.canAction(two, 'enemy', 'collectiveDelusion'), false);
});

test('The Night Nurse’s Report and the Unfinished Casebook: the Report’s first restrained horror shows the two nearest it', () => {
  const s = low(hand(CIRCLE(), DREAMERS(), { player: { collectiveDelusion: 1, unfinishedCasebook: 1 } }));
  const ev = act(s, 'collectiveDelusion');
  const cb = fired(ev, 'unfinishedCasebook');
  assert.equal(cb.length, 1);
  assert.deepEqual(cb[0].ids.slice(0, 1), ['e0']);
  assert.equal(cb[0].data.n, 2, 'the two hidden horrors that move');
  assert.ok(byId(s, 'e2').revealed && byId(s, 'e5').revealed);
  assert.ok(Engine.casebookRead(s, 'player', 'collectiveDelusion'));
});

test('The Night Nurse’s Report in a descent: 6 sanity, refused at half or above and when the purse cannot pay; spent as sanity lost', () => {
  const mods = { collectiveDelusion: 1 };
  const run = runOn(['collective_delusion'], CIRCLE(), DREAMERS(), mods, 19);
  const g = run.fight.game;
  run.maxSanity = 40; Run.sanity(run, 0);
  assert.equal(Run.delusionPrice(run), 6);
  assert.equal(Run.delusionWhy(run), null);
  const lost = run.fight.sanityLost || 0;
  const ev = Run.useAction(run, 'collectiveDelusion');
  assert.ok(ev);
  assert.equal(run.sanity, 13);
  assert.equal(ev.delusionSanity, 6);
  assert.equal(run.fight.sanityLost, lost + 6);
  assert.ok(Engine.heldNow(g, byId(g, 'e0')));
  assert.equal(Run.delusionWhy(run), 'Spent in this fight.');
  assert.equal(Run.useAction(run, 'collectiveDelusion'), null);
  // At half or above: refused.
  const high = runOn(['collective_delusion'], CIRCLE(), DREAMERS(), mods, 30);
  high.maxSanity = 40; Run.sanity(high, 0);
  assert.equal(Run.delusionWhy(high), 'Only under half your sanity.');
  assert.equal(Run.useAction(high, 'collectiveDelusion'), null);
  // A purse that cannot pay and keep some.
  const poor = runOn(['collective_delusion'], CIRCLE(), DREAMERS(), mods, 6);
  poor.maxSanity = 40; Run.sanity(poor, 0);
  assert.match(Run.delusionWhy(poor), /^It takes more than 6 sanity/);
  // Without the relic.
  const none = runOn([], CIRCLE(), DREAMERS(), {}, 10);
  assert.equal(Run.delusionWhy(none), 'No Night Nurse’s Report in this fight.');
  assert.equal(Run.useAction(none, 'collectiveDelusion'), null);
});

test('The Doctor’s Thesis in a descent: its credit comes off the Night Nurse’s Report, the Seize and Committal, never under nothing, and is spent', () => {
  const run = runOn(['collective_delusion', 'doctors_thesis'], CIRCLE(), DREAMERS(), { collectiveDelusion: 1, doctorsThesis: 1, seize: true }, 19);
  run.maxSanity = 40; Run.sanity(run, 0);
  const g = run.fight.game;
  g.memo.player.doctorsThesis = { ids: ['x', 'y'], credit: 4 };
  assert.equal(Run.delusionPrice(run), 2);
  assert.equal(Run.seizeCost(run), 0, 'the Seize (4) costs nothing with 4 of credit');
  assert.equal(Run.seizeBase(run), 4);
  const well = run.wellSpent || 0;
  const ev = Run.useAction(run, 'collectiveDelusion');
  assert.ok(ev);
  assert.equal(run.sanity, 17, 'paid 2');
  assert.deepEqual(fired(ev, 'doctorsThesis').map(e => e.data.cut), [4]);
  assert.equal(g.memo.player.doctorsThesis.credit, 0, 'spent');
  assert.deepEqual(g.memo.player.doctorsThesis.ids, ['x', 'y'], 'the identifications are kept');
  assert.equal(run.wellSpent || 0, well, 'no Well: nothing counted');
  // More credit than the price: the price is nothing and the rest is kept.
  const rich = runOn(['collective_delusion', 'doctors_thesis'], CIRCLE(), DREAMERS(), { collectiveDelusion: 1, doctorsThesis: 1 }, 19);
  rich.maxSanity = 40; Run.sanity(rich, 0);
  rich.fight.game.memo.player.doctorsThesis = { ids: [], credit: 10 };
  assert.equal(Run.delusionPrice(rich), 0);
  assert.ok(Run.useAction(rich, 'collectiveDelusion'));
  assert.equal(rich.sanity, 19);
  assert.equal(rich.fight.game.memo.player.doctorsThesis.credit, 4);
  // Credit with no Thesis held reads nothing.
  const plain = runOn(['collective_delusion'], CIRCLE(), DREAMERS(), { collectiveDelusion: 1 }, 19);
  plain.fight.game.memo.player.doctorsThesis = { ids: [], credit: 10 };
  assert.equal(Run.delusionPrice(plain), 6);
  assert.equal(Run.thesisCredit(plain), 0);
});

test('The Doctor’s Thesis in a descent: Committal’s price comes down by the credit as the horror turns', () => {
  // e0 restrained beside your major; your captain takes the runner at (1,3): their army loses a piece, e0 turns.
  const P = [['major', 3, 2], ['captain', 2, 3], ['banner', 5, 5]];
  const F = [['runner', 2, 2], ['runner', 1, 3], ['seer', 0, 4], ['banner', 0, 0]];
  const turn = credit => {
    const run = runOn(['doctors_thesis'], P, F, { restraint: true, committal: true, doctorsThesis: 1 }, 30);
    const g = run.fight.game;
    g.memo.player.doctorsThesis = { ids: [], credit };
    again(g);
    assert.ok(Run.useAction(run, 'restraint', 'e0'));
    const before = run.sanity;
    again(g);
    const ev = Run.playerMove(run, { pieceId: 'p1', r: 1, c: 3 });
    assert.equal(ev.attack.result, 'attacker');
    assert.equal(fired(ev, 'committal').length, 1, 'the restrained horror turns');
    return { paid: before - run.sanity, ev, g };
  };
  assert.equal(turn(0).paid, C.SANITY.committal);
  const two = turn(2);
  assert.equal(two.paid, C.SANITY.committal - 2);
  assert.deepEqual(fired(two.ev, 'doctorsThesis').map(e => e.data.cut), [2]);
  assert.equal(two.g.memo.player.doctorsThesis.credit, 0);
  assert.equal(turn(9).paid, 0, 'never under nothing');
});

/* ---------- The Admission Ledger ---------- */
test('The Admission Ledger: an admission gives back its price and 2 sanity more a copy, never counted as spent', () => {
  const admitOne = (relics, flags) => {
    const run = descent(relics, 'asylum', 21, flags);
    run.screen = 'reward';
    run.result = { admissions: [{ id: 'e9', type: 'runner' }] };
    run.sanity = 30;
    const well = run.wellSpent || 0;
    assert.ok(Run.admit(run, 'e9'));
    assert.equal(run.wellSpent || 0, well);
    return run;
  };
  const price = Run.admissionPrice('runner');
  assert.equal(admitOne([]).sanity, 30 - price);
  const one = admitOne(['admission_ledger']);
  assert.equal(one.sanity, 32);
  assert.ok((one.catalogNotes || []).some(x => x.relic === 'admission_ledger'));
  assert.equal(admitOne(['admission_ledger', 'admission_ledger']).sanity, 34);
  // The classic rules, and the base game with only its own flag named off: paid as ever.
  assert.equal(admitOne(['admission_ledger'], ['classic']).sanity, 30 - price, 'the classic rules: paid as ever');
  assert.equal(admitOne(['admission_ledger'], ['-admissionLedger']).sanity, 30 - price, 'flag off: paid as ever');
  // The purse must still hold the price to admit.
  const poor = descent(['admission_ledger'], 'asylum', 21);
  poor.screen = 'reward';
  poor.result = { admissions: [{ id: 'e9', type: 'runner' }] };
  poor.sanity = price;
  assert.equal(Run.admit(poor, 'e9'), null);
});

/* ---------- The Clawed Case File ---------- */
test('The Clawed Case File: a former horror’s first kill in each fight restores 3 sanity a copy; its every kill is counted', () => {
  const play = (k, unit) => {
    const s = hand([['major', 4, 2, { unit: unit || 'u1' }], ['major', 4, 3, { unit: 'u2' }], ['banner', 5, 5]],
      [['runner', 3, 2], ['runner', 2, 2], ['runner', 1, 2], ['banner', 0, 0]], { player: { reversalDiagnosis: k } });
    s.memo.player.reversal = { former: ['u1'], kills: {} };
    return s;
  };
  const s = play(1);
  const ev = mine(s, 'p0', 3, 2);
  assert.equal(ev.attack.result, 'attacker');
  assert.deepEqual(fired(ev, 'reversalDiagnosis').map(e => e.data), [{ kind: 'first', sanity: 3 }]);
  assert.equal(fired(ev, 'reversalDiagnosis')[0].seen, 'owner');
  const ev2 = mine(s, 'p0', 2, 2);
  assert.equal(fired(ev2, 'reversalDiagnosis').length, 0, 'the second kill pays nothing');
  assert.deepEqual(s.memo.player.reversal.kills, { p0: 2 });
  assert.equal(Engine.viewFor(s, 'enemy').memo.player.reversal, undefined);
  assert.deepEqual(fired(mine(play(2), 'p0', 3, 2), 'reversalDiagnosis').map(e => e.data.sanity), [6]);
  // A soldier that was never a horror: nothing.
  const other = play(1, 'u3');
  assert.equal(fired(mine(other, 'p0', 3, 2), 'reversalDiagnosis').length, 0);
  assert.deepEqual(other.memo.player.reversal.kills, {});
  // No memo written (the relic unheld as the fight began): nothing.
  const bare = hand([['major', 4, 2, { unit: 'u1' }], ['banner', 5, 5]], [['runner', 3, 2], ['banner', 0, 0]], { player: { reversalDiagnosis: 1 } });
  assert.equal(fired(mine(bare, 'p0', 3, 2), 'reversalDiagnosis').length, 0);
  // The sanity reaches the purse in a descent.
  const run = descent(['reversal_diagnosis']);
  run.sanity = 20;
  Run.catalogPay(run, { fired: [{ rule: 'reversalDiagnosis', side: 'player', ids: ['p0'], data: { kind: 'first', sanity: 3 } }] });
  assert.equal(run.sanity, 23);
});

// The Clawed Case File merged into the Admission Ledger, which holds its rule (mods reversalDiagnosis).
test('The Admission Ledger’s Case File in a descent: the fight starts with the admitted horrors written down; every third kill teaches', () => {
  const run = descent(['admission_ledger']);
  run.screen = 'reward';
  run.result = { admissions: [{ id: 'e9', type: 'runner' }] };
  run.sanity = run.maxSanity;
  Run.admit(run, 'e9');
  const u = run.army.find(x => x.admitted);
  assert.ok(u);
  run.screen = 'map';
  const g = fight(run);
  assert.deepEqual(g.memo.player.reversal, { former: [u.uid], kills: {} });
  assert.equal(Engine.viewFor(g, 'enemy').memo.player.reversal, undefined);
  // Development: two kills, then one more in another fight, teaches; the count is kept on the soldier's record.
  const fake = kills => ({ pieces: [{ id: 'p0', owner: 'player', unit: u.uid, type: u.type, alive: true }], memo: { player: { reversal: { former: [u.uid], kills: { p0: kills } } } } });
  const before = u.quirks.length, summary = { quirks: [] };
  Run.catalogAfterFight(run, fake(2), false, summary);
  assert.equal(u.dev.reversal, 2);
  assert.equal(u.quirks.length, before);
  Run.catalogAfterFight(run, fake(1), true, summary);
  assert.equal(u.dev.reversal, 0);
  assert.equal(u.quirks.length, before + 1);
  assert.ok(summary.quirks.every(x => x.by === 'reversalDiagnosis'));
  // Seven kills in one fight: two abilities, one kill carried.
  Run.catalogAfterFight(run, fake(7), true, summary);
  assert.equal(u.dev.reversal, 1);
  assert.ok(u.quirks.length >= before + 2);
  // A soldier that was never a horror learns nothing by it.
  const v = run.army.find(x => !x.admitted && Engine.INFO[x.type].mover);
  const q0 = v.quirks.length;
  Run.catalogAfterFight(run, { pieces: [{ id: 'p1', owner: 'player', unit: v.uid, type: v.type, alive: true }], memo: { player: { reversal: { former: [], kills: { p1: 6 } } } } }, true, { quirks: [] });
  assert.equal(v.quirks.length, q0);
  // Without the relic: no memo written.
  const plain = descent([]);
  assert.equal((fight(plain).memo.player || {}).reversal, undefined);
});

/* ---------- The report lines ---------- */
test('batch I5: the report lines read every kind of entry, and entries with no data fields', () => {
  for (const rule of ['unfinishedCasebook', 'doctorsThesis', 'reversalDiagnosis', 'collectiveDelusion']) {
    for (const data of [{}, { kind: 'spent' }, { kind: 'credit' }, { kind: 'first' }, { kind: 'shown', n: 1 }, { kind: 'restrained', n: 3 }]) {
      for (const side of ['player', 'enemy']) {
        const t = C.firedText({ rule, side, ids: [], data }, 'player', null);
        assert.equal(typeof t, 'string');
        assert.ok(!/undefined|NaN/.test(t), `${rule}: ${t}`);
      }
    }
  }
  assert.match(C.firedText({ rule: 'doctorsThesis', side: 'player', ids: [], data: { kind: 'spent', cut: 2 } }, 'player', null), /2 sanity off the price/);
});
