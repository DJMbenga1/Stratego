'use strict';
/* The revised relic catalog, batch E (docs/RELIC_CATALOG.md): rank. Each relic is a growth (read by fightPair for every
 * clash, so the clash, the odds on screen and the horrors' search agree), a mark on a piece, or a stage of the one combat
 * pipeline (the Underlined Primer, the Foolscap Pact, the Private’s Pay Book). A growth counts only against a mover. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { Engine, hand, hidden, go, mine, fired, clash, fireOn } = require('./helpers/catalog.js');
const Run = require('../js/run.js');
const C = require('../js/content.js');

const BATCH = ['last_recruit', 'abandoned_face', 'inverted_crown', 'pendulum', 'broken_hierarchy', 'empty_barracks', 'blind_general', 'glass_coffin',
  'bloodied_crown', 'crown_of_delirium', 'last_man_standing', 'second_law', 'false_king', 'pact_of_equals', 'last_among_men', 'immortal_coward',
  'order_of_no_retreat', 'colours_old_regiment', 'rat_kings_crown'];
// One attack: the player's piece at (4,2) on the horror at (3,2), with a hand-built state's own extras.
function duel(att, def, mods, extra) {
  const s = hand([[att, 4, 2, (extra && extra.att) || {}], ['banner', 5, 5]], [[def, 3, 2, (extra && extra.def) || {}], ['banner', 0, 0]], { player: mods });
  if (extra && extra.before) extra.before(s);
  const ev = go(s, 'p0', 3, 2);
  return { s, ev, result: ev.attack.result };
}

test('batch E: every relic has its flag, icon, stack line and a mod default, and is dealt only with its flag', () => {
  for (const id of BATCH) {
    const R = C.RELICS[id];
    assert.ok(R && R.flag && Engine.XFLAGS[R.flag].group === 'catalog', id);
    assert.equal(Engine.CATALOG_RELICS[id], R.flag);
    assert.ok(R.icon && R.icon !== 'r_unknown' && typeof R.stack.line(2) === 'string', id);
    for (const k of Object.keys(R.mods || {})) assert.equal(typeof Engine.MOD_DEFAULTS[k], 'number', id + ' ' + k);
  }
  const on = Run.newRun({ seed: 3, start: 'grandarmy', flags: ['group:catalog'] });
  on.act = 3;
  const pool = Run.relicPool(on);
  // The Kennel's crown is the Kennel's; the Boy’s Enlistment Card waits for a relic that calls reserves up.
  for (const id of BATCH.filter(x => x !== 'rat_kings_crown' && x !== 'last_recruit')) assert.ok(pool.indexOf(id) >= 0, id + ' dealt on floor III');
  assert.ok(pool.indexOf('rat_kings_crown') < 0 && pool.indexOf('last_recruit') < 0);
  on.relics.push('reserve_battalion');
  assert.ok(Run.relicPool(on).indexOf('last_recruit') >= 0);
  // Under the classic rules none is dealt; in the base game each waits for its own flag (named off, it is not dealt).
  assert.deepEqual(Run.relicPool(Run.newRun({ seed: 3, start: 'grandarmy', flags: ['classic'] })).filter(id => BATCH.indexOf(id) >= 0), []);
  for (const id of BATCH) {
    const off = Run.newRun({ seed: 3, start: 'grandarmy', flags: ['-' + C.RELICS[id].flag] });
    off.act = 3;
    assert.ok(Run.relicPool(off).indexOf(id) < 0, id + ' is not dealt with its own flag off');
  }
});

test('The Boy’s Enlistment Card: a reserve called up fights two ranks higher in its first attack, which spends it', () => {
  const s = hand([['sapper', 4, 2], ['banner', 5, 5]], [['major', 3, 2], ['major', 2, 2], ['banner', 0, 0]], { player: { lastRecruit: 1 } });
  const ev0 = fireOn(s, 'reserveEntered', { side: 'player', piece: Engine.byId(s, 'p0'), source: 'reserveBattalion' });
  assert.equal(fired(ev0, 'lastRecruit').length, 1);
  assert.equal(Engine.byId(s, 'p0').combatMark.lastRecruit, 2);
  assert.equal(go(s, 'p0', 3, 2).attack.result, 'attacker', 'a 3 fights as a 5 against a 4');
  assert.equal(Engine.byId(s, 'p0').combatMark.lastRecruit, 0, 'spent by the first attack');
  assert.equal(mine(s, 'p0', 2, 2).attack.result, 'defender');
});

test('The Papier-Mache Mask: a soldier whose disguise comes off fights two ranks higher in its next attack, once a soldier', () => {
  const s = hand([['sapper', 4, 2, { revealed: false, seen: null, mask: 'warlord' }], ['banner', 5, 5]], [['runner', 3, 2], ['major', 2, 2], ['major', 1, 2], ['banner', 0, 0]], { player: { abandonedFace: 1 } });
  fireOn(s, 'fightStart');
  assert.deepEqual(s.memo.player.abandonedFace.faces, ['p0']);
  // The disguise comes off in its first attack; the next fights two higher, the one after as it is.
  const first = go(s, 'p0', 3, 2);
  assert.equal(first.attack.result, 'attacker');
  assert.equal(fired(first, 'abandonedFace').length, 1);
  assert.equal(mine(s, 'p0', 2, 2).attack.result, 'attacker', 'a 3 fights as a 5 against a 4');
  assert.equal(mine(s, 'p0', 1, 2).attack.result, 'defender');
  // The horrors' view never holds the list of disguises.
  assert.equal(Engine.viewFor(s, 'enemy').memo.player.abandonedFace, undefined);
});

test('The Mummer’s Crown: ranks 1 to 3 two higher, 5 to 7 two lower, a 4 as it is; a 1 still strikes and a 3 still clears', () => {
  assert.equal(clash('runner', 'major', { invertedCrown: 1 }).result, 'both');
  assert.equal(clash('captain', 'major', { invertedCrown: 1 }).result, 'both');
  assert.equal(clash('major', 'colonel', { invertedCrown: 1 }).result, 'defender');
  assert.equal(clash('runner', 'major', { invertedCrown: 2 }).result, 'attacker');
  assert.equal(clash('assassin', 'warlord', { invertedCrown: 1 }).result, 'attacker');
  assert.equal(clash('sapper', 'mine', { invertedCrown: 1 }).result, 'attacker');
  assert.equal(clash('runner', 'mine', { invertedCrown: 3 }).result, 'defender', 'a trap is no mover');
});

test('The Stairwell Pendulum: two ranks higher on the odd rounds, one lower on the even ones; its swing is told as each turn of yours begins', () => {
  const at = turn => duel('sapper', 'colonel', { pendulum: 1 }, { before: s => { s.turnCount = turn; } }).result;
  assert.equal(at(1), 'both');
  assert.equal(at(2), 'defender');
  assert.equal(at(3), 'both');
  assert.equal(duel('sapper', 'colonel', { pendulum: 2 }).result, 'attacker');
  // Defending is not swung.
  const s = hand([['sapper', 3, 2], ['banner', 5, 5]], [['major', 2, 2], ['banner', 0, 0]], { player: { pendulum: 1 } });
  s.turn = 'enemy';
  assert.equal(go(s, 'e0', 3, 2).attack.result, 'attacker');
  const t = hand([['sapper', 4, 2], ['banner', 5, 5]], [['major', 2, 2], ['banner', 0, 0]], { player: { pendulum: 1 } });
  assert.equal(fired(fireOn(t, 'fightStart'), 'pendulum')[0].data.up, true);
  assert.equal(fired(fireOn(t, 'turnEnd', { side: 'enemy' }), 'pendulum')[0].data.up, false, 'the round turns over: the next is even');
  assert.equal(fired(fireOn(t, 'turnEnd', { side: 'player' }), 'pendulum').length, 0);
});

test('The Redrawn Order of Battle: one rank for each lower soldier of yours beside it, at most two a copy', () => {
  const at = (mods, beside) => {
    const s = hand([['major', 4, 2], ['banner', 5, 5]].concat(beside), [['captain', 3, 2], ['banner', 0, 0]], { player: mods });
    return go(s, 'p0', 3, 2).attack.result;
  };
  const three = [['runner', 4, 3], ['sapper', 5, 2], ['seer', 4, 1]];
  assert.equal(at({ brokenHierarchy: 1 }, three), 'both', 'a 4 fights as a 6: two of the three count');
  assert.equal(at({ brokenHierarchy: 2 }, three), 'attacker');
  assert.equal(at({ brokenHierarchy: 1 }, [['colonel', 4, 3], ['mine', 5, 2]]), 'defender', 'a higher rank and a trap never count');
  assert.equal(at({}, three), 'defender');
});

test('The Dormitory Key: one rank a copy for every two places left empty, at most three; the run counts them as the fight starts', () => {
  const at = (slots, k) => duel('sapper', 'captain', { emptyBarracks: k }, { before: s => { s.memo.player.emptyBarracks = slots; } }).result;
  assert.equal(at(5, 1), 'defender');
  assert.equal(at(6, 1), 'both', 'three ranks: a 3 fights as a 6');
  assert.equal(at(12, 1), 'both', 'at most three a copy');
  assert.equal(at(12, 2), 'attacker');
  const run = Run.newRun({ seed: 5, start: 'grandarmy', flags: ['group:catalog'] });
  run.relics.push('empty_barracks');
  Run.enterNode(run, run.map.rows[0].find(x => x.kind === 'fight').id);
  run.fight.lineup = run.fight.lineup.slice(0, 6);
  assert.ok(Run.lockLineup(run), Run.lockWhy(run));
  Run.beginFight(run);
  const g = run.fight.game, fielded = g.pieces.filter(p => p.owner === 'player' && p.type !== 'banner').length;
  assert.ok(g.memo.player.emptyBarracks >= 4, 'six fielded leave places empty: ' + g.memo.player.emptyBarracks + ' (' + fielded + ' fielded)');
  assert.equal(Engine.viewFor(g, 'enemy').memo.player.emptyBarracks, g.memo.player.emptyBarracks, 'public: both sides see the field');
});

test('The General’s Dark Spectacles: two ranks higher against a horror you have not identified, none against one you have', () => {
  assert.equal(clash('sapper', 'major', { blindGeneral: 1 }, [], hidden).result, 'attacker');
  assert.equal(clash('sapper', 'major', { blindGeneral: 1 }).result, 'defender', 'shown: identified');
  // Narrowed to one kind by your facts: identified, though hidden.
  const s = hand([['sapper', 4, 2], ['banner', 5, 5]], [['major', 3, 2, hidden], ['banner', 0, 0]], { player: { blindGeneral: 1 } });
  s.facts.player.e0 = Engine.TYPES.filter(t => t !== 'major');
  assert.equal(go(s, 'p0', 3, 2).attack.result, 'defender');
});

test('The Glass Coffin: every mover of yours is shown as the fight starts, and fights one rank higher while shown', () => {
  const s = hand([['major', 5, 0, hidden], ['captain', 5, 1, hidden], ['mine', 4, 3, hidden], ['banner', 5, 5, hidden]], [['major', 0, 3], ['banner', 0, 0]], { player: { glassCoffin: 1 } });
  const ev = fireOn(s, 'deploy', { side: 'player', choices: s.deployChoices });
  assert.equal(fired(ev, 'glassCoffin')[0].data.n, 2);
  assert.deepEqual(s.pieces.filter(p => p.owner === 'player' && p.revealed).map(p => p.type).sort(), ['captain', 'major']);
  assert.equal(clash('major', 'colonel', { glassCoffin: 1 }).result, 'both');
  assert.equal(clash('major', 'colonel', { glassCoffin: 2 }).result, 'attacker');
});

test('The Spiked Iron Crown: two ranks higher, and each piece of yours that falls tolls 2 sanity a copy more', () => {
  const w = clash('sapper', 'colonel', { bloodiedCrown: 1 });
  assert.equal(w.result, 'both');
  assert.deepEqual(fired(w.ev, 'bloodiedCrown').map(e => e.data.toll), [2]);
  assert.equal(clash('major', 'colonel', { bloodiedCrown: 1 }).result, 'attacker');
  assert.deepEqual(fired(clash('major', 'colonel', { bloodiedCrown: 1 }).ev, 'bloodiedCrown'), [], 'nothing of yours fell');
  assert.deepEqual(fired(clash('runner', 'warlord', { bloodiedCrown: 2 }).ev, 'bloodiedCrown').map(e => e.data.toll), [4]);
});

test('The Asylum Circlet: one rank a copy for every fifth of the most sanity that is gone; the horrors never see the purse', () => {
  const at = (n, k) => duel('sapper', 'captain', { crownOfDelirium: k }, { before: s => { s.sanity = { n, max: 100 }; } }).result;
  assert.equal(at(100, 1), 'defender');
  assert.equal(at(41, 1), 'defender', 'just under three fifths gone: two ranks');
  assert.equal(at(40, 1), 'both', 'three fifths gone: a 3 fights as a 6');
  assert.equal(at(40, 2), 'attacker');
  const s = hand([['sapper', 4, 2], ['banner', 5, 5]], [['captain', 3, 2], ['banner', 0, 0]], { player: { crownOfDelirium: 1 } });
  s.sanity = { n: 10, max: 100 };
  assert.equal(Engine.viewFor(s, 'enemy').sanity, undefined);
});

test('The Scratched Photograph: each distinct mover of yours that falls makes the rest fight one rank higher', () => {
  const s = hand([['runner', 4, 2], ['sapper', 4, 3], ['banner', 5, 5]], [['major', 3, 2], ['major', 3, 3], ['banner', 0, 0]], { player: { lastManStanding: 1 } });
  const lost = go(s, 'p0', 3, 2);
  assert.equal(lost.attack.result, 'defender');
  assert.deepEqual(s.memo.player.lastManStanding, ['p0']);
  assert.equal(fired(lost, 'lastManStanding')[0].data.n, 1);
  assert.equal(mine(s, 'p1', 3, 3).attack.result, 'both', 'a 3 fights as a 4');
});

test('The Underlined Primer: a win at equal ranks, both destroyed in a win by rank over a lower horror; strikes and traps unchanged', () => {
  const eq = clash('major', 'major', { secondLaw: 1 });
  assert.equal(eq.result, 'attacker');
  assert.equal(eq.k.kind, 'tieWon');
  const up = clash('colonel', 'major', { secondLaw: 1, twinGraves: 1, pactOfEquals: 1 });
  assert.equal(up.result, 'both');
  assert.equal(up.k.kind, 'law');
  assert.deepEqual(fired(up.ev, 'twinGraves'), [], 'its "both" is no tie');
  assert.deepEqual(fired(up.ev, 'pactOfEquals'), [], 'and the Pact does not save from it');
  assert.equal(clash('major', 'colonel', { secondLaw: 1 }).result, 'defender');
  assert.equal(clash('assassin', 'warlord', { secondLaw: 1 }).result, 'attacker');
  assert.equal(clash('sapper', 'mine', { secondLaw: 1 }).result, 'attacker');
  // Defending: the horror that attacks at equal ranks loses.
  const s = hand([['major', 3, 2], ['banner', 5, 5]], [['major', 2, 2], ['banner', 0, 0]], { player: { secondLaw: 1 } });
  s.turn = 'enemy';
  assert.equal(go(s, 'e0', 3, 2).attack.result, 'defender');
});

test('The Paste Crown: a rank 1 crowned as you arrange starts shown and fights as a 7; against a trap it is a 1', () => {
  const s = hand([['assassin', 4, 2, hidden], ['runner', 4, 3, hidden], ['banner', 5, 5]], [['captain', 3, 2], ['mine', 3, 3], ['banner', 0, 0]], { player: { falseKing: 1 } });
  s.phase = 'deploy';
  assert.equal(Engine.deployAction(s, 'player', 'falseKing', 'p1'), false, 'only a rank 1');
  assert.ok(Engine.deployAction(s, 'player', 'falseKing', 'p0'));
  assert.deepEqual(s.memo.player.falseKing.ids, ['p0']);
  s.phase = 'battle';
  const ev = fireOn(s, 'fightStart');
  assert.deepEqual(fired(ev, 'falseKing')[0].ids, ['p0']);
  assert.ok(Engine.byId(s, 'p0').revealed);
  assert.ok(Engine.crowned(Engine.viewFor(s, 'enemy'), Engine.byId(s, 'p0')), 'the horrors see the crown');
  assert.equal(go(s, 'p0', 3, 2).attack.result, 'attacker', 'a 1 as a 7 beats a 6');
  // Taking the crown off again, as you arrange.
  const t = hand([['assassin', 4, 2], ['banner', 5, 5]], [['mine', 3, 2], ['banner', 0, 0]], { player: { falseKing: 1 } });
  t.phase = 'deploy';
  Engine.deployAction(t, 'player', 'falseKing', 'p0');
  Engine.deployAction(t, 'player', 'falseKing', 'p0');
  assert.deepEqual(t.memo.player.falseKing.ids, []);
  t.memo.player.falseKing = { ids: ['p0'], crowned: true };
  t.phase = 'battle';
  assert.equal(go(t, 'p0', 3, 2).attack.result, 'defender');
});

test('The Foolscap Pact: the first tie of yours in each fight (equal ranks, or the Spirit Level\'s) leaves your soldier standing; no Twin Graves', () => {
  const s = hand([['major', 4, 2], ['major', 4, 3], ['banner', 5, 5]], [['major', 3, 2], ['major', 3, 3], ['banner', 0, 0]], { player: { pactOfEquals: 1, twinGraves: 1 } });
  const first = go(s, 'p0', 3, 2);
  assert.equal(first.attack.result, 'attacker');
  assert.equal(fired(first, 'pactOfEquals').length, 1);
  assert.deepEqual(fired(first, 'twinGraves'), []);
  const second = mine(s, 'p1', 3, 3);
  assert.equal(second.attack.result, 'both', 'once in each fight a copy');
  assert.equal(fired(second, 'twinGraves').length, 1);
  assert.equal(clash('sapper', 'colonel', { pactOfEquals: 1, greatLeveller: 1 }).result, 'attacker', 'a levelled tie');
  assert.equal(clash('sapper', 'major', { pactOfEquals: 1 }).result, 'defender', 'no tie');
});

test('The Private’s Pay Book: the first rank 1 a clash would destroy in each fight stands', () => {
  const s = hand([['assassin', 4, 2], ['banner', 5, 5]], [['major', 3, 2], ['banner', 0, 0]], { player: { lastAmongMen: 1 } });
  const held = go(s, 'p0', 3, 2);
  assert.equal(held.attack.result, 'held');
  assert.ok(Engine.byId(s, 'p0').alive && Engine.byId(s, 'e0').alive);
  assert.equal(fired(held, 'lastAmongMen')[0].data.held, true);
  assert.equal(mine(s, 'p0', 3, 2).attack.result, 'defender', 'once in each fight a copy');
  assert.equal(clash('assassin', 'assassin', { lastAmongMen: 1 }).result, 'attacker', 'where both would fall, the horror alone');
  assert.equal(clash('runner', 'major', { lastAmongMen: 1 }).result, 'defender', 'a 2 is no rank 1');
});

test('The Deserter’s Discharge Paper: each soldier draws back from its first losing attack, and fights one rank lower after each draw-back', () => {
  const s = hand([['major', 4, 2], ['banner', 5, 5]], [['colonel', 3, 2], ['sapper', 4, 3], ['banner', 0, 0]], { player: { immortalCoward: 1 } });
  const p = Engine.byId(s, 'p0');
  p.withdrawFrom = Engine.withdrawSources(s, p);
  p.withdraws = p.withdrawFrom.length;
  assert.deepEqual(p.withdrawFrom, ['immortalCoward']);
  const back = go(s, 'p0', 3, 2);
  assert.equal(back.attack.result, 'withdrew');
  assert.equal(fired(back, 'immortalCoward').length, 1);
  assert.equal(p.combatMark.coward, -1);
  assert.equal(mine(s, 'p0', 4, 3).attack.result, 'both', 'a 4 fights as a 3');
});

test('The Nailed General Order: nothing draws back, and a horror that beats your attack by rank fights lower by its rank', () => {
  const s = hand([['major', 4, 2], ['runner', 4, 3], ['seer', 5, 2], ['banner', 5, 5]], [['captain', 3, 2], ['banner', 0, 0]], { player: { orderOfNoRetreat: 1, anyWithdraw: 3, steel: 1 } });
  assert.deepEqual(Engine.withdrawSources(s, Engine.byId(s, 'p2')), [], 'a seer has no draw-back');
  assert.equal(Engine.canAction(s, 'player', 'steel'), false, 'no Steel');
  const lost = go(s, 'p0', 3, 2);
  assert.equal(lost.attack.result, 'defender');
  assert.deepEqual(fired(lost, 'orderOfNoRetreat').map(e => e.data.lower), [4]);
  assert.equal(Engine.byId(s, 'e0').combatMark.noRetreat, -4);
  // The 6 fights as a 2: a 2 that attacks it ties.
  s.pieces.find(p => p.id === 'p1').r = 4; s.pieces.find(p => p.id === 'p1').c = 2;
  assert.equal(mine(s, 'p1', 3, 2).attack.result, 'both');
});

test('Colours of the Old Regiment: a soldier beside a veteran fights one rank higher; the run marks the veterans', () => {
  const at = mark => {
    const s = hand([['sapper', 4, 2], ['runner', 4, 3, mark ? { combatMark: { veteran: 1 } } : {}], ['banner', 5, 5]], [['major', 3, 2], ['banner', 0, 0]], { player: { coloursOldRegiment: 1 } });
    return go(s, 'p0', 3, 2).attack.result;
  };
  assert.equal(at(true), 'both');
  assert.equal(at(false), 'defender');
  const run = Run.newRun({ seed: 7, start: 'grandarmy', flags: ['group:catalog'] });
  run.relics.push('colours_old_regiment');
  const movers = run.army.filter(u => Engine.INFO[u.type].mover), vet = movers[0], young = movers[1];
  vet.kills = 5; young.kills = 4;   // a veteran is five kills (Run.VETERAN_MARK), four is not
  Run.enterNode(run, run.map.rows[0].find(x => x.kind === 'fight').id);
  if (run.fight.lineup.indexOf(vet.uid) < 0) run.fight.lineup[0] = vet.uid;
  if (run.fight.lineup.indexOf(young.uid) < 0) run.fight.lineup[1] = young.uid;
  assert.ok(Run.lockLineup(run), Run.lockWhy(run));
  Run.beginFight(run);
  assert.ok(run.fight.game.pieces.some(p => p.unit === young.uid), 'the four-kill soldier fights');
  const marked = run.fight.game.pieces.filter(p => p.combatMark && p.combatMark.veteran).map(p => p.unit);
  assert.deepEqual(marked, [vet.uid]);
  assert.equal(Run.VETERAN_MARK, 5);
});

test('The Rat King’s Crown: a dog on top of a pile fights one rank higher a copy for each dog under it', () => {
  assert.equal(duel('sapper', 'major', { ratKingsCrown: 1 }, { att: { under: ['x1', 'x2'] } }).result, 'attacker');
  assert.equal(duel('sapper', 'major', { ratKingsCrown: 1 }, { att: { under: ['x1'] } }).result, 'both');
  assert.equal(duel('sapper', 'major', { ratKingsCrown: 1 }).result, 'defender');
});

test('batch E: the run pays the Spiked Iron Crown’s toll and sets the purse the Asylum Circlet reads; the Order blocks Steel', () => {
  const run = Run.newRun({ seed: 11, start: 'grandarmy', flags: ['group:catalog'] });
  run.relics.push('bloodied_crown', 'crown_of_delirium', 'order_of_no_retreat');
  Run.enterNode(run, run.map.rows[0].find(x => x.kind === 'fight').id);
  assert.ok(Run.lockLineup(run), Run.lockWhy(run));
  Run.beginFight(run);
  const g = run.fight.game;
  assert.deepEqual(g.sanity, { n: run.sanity, max: run.maxSanity });
  assert.match(Run.steelWhy(run), /Nailed General Order/);
  const before = run.sanity, ev = { fired: [{ rule: 'bloodiedCrown', side: 'player', ids: ['p0'], data: { toll: 2 } }] };
  Run.catalogPay(run, ev);
  assert.equal(run.sanity, before - 2);
  assert.equal(ev.sanityLoss, 2);
});
