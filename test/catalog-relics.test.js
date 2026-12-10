'use strict';
/* The revised relic catalog, first batches (docs/RELIC_CATALOG.md, js/catalog-relics.js): the clash record, the flags
 * that keep every new relic out of a descent until the owner turns them on, and each relic's rule, its copies and the
 * cases it must leave alone. */
const test = require('node:test');
const assert = require('node:assert/strict');
const Engine = require('../js/engine.js');
const Run = require('../js/run.js');
const C = require('../js/content.js');

// A built position on the 6x6 skirmish board (lakes at (2,1) (3,1) (2,4) (3,4)); every piece face up unless told.
function hand(player, enemy, mods) {
  const s = Engine.createGame('skirmish');
  s.pieces = [];
  const mk = (id, owner, [type, r, c, extra]) => Object.assign({ id, owner, type, r, c, alive: true, revealed: true, seen: 'fight', mask: null, moved: false, movedFar: false,
    far: 0, steps: 0, lastFrom: null, quirks: [], moveOnce: 0, kills: 0, unit: null }, extra || {});
  player.forEach((x, i) => s.pieces.push(mk('p' + i, 'player', x)));
  enemy.forEach((x, i) => s.pieces.push(mk('e' + i, 'enemy', x)));
  s.phase = 'battle';
  s.turn = 'player';
  for (const side of ['player', 'enemy']) {
    s.armies[side] = {};
    for (const p of s.pieces.filter(q => q.owner === side)) s.armies[side][p.type] = (s.armies[side][p.type] || 0) + 1;
  }
  if (mods) {
    if (mods.player) Object.assign(s.mods.player, mods.player);
    if (mods.enemy) Object.assign(s.mods.enemy, mods.enemy);
  }
  Engine.fillUses(s);
  return s;
}
const go = (s, id, r, c) => Engine.applyMove(s, { pieceId: id, r, c });
const fired = (ev, rule) => (ev.fired || []).filter(e => e.rule === rule);
// The clash record as the rules see it: a probe rule held through its own mod.
const CLASHES = [];
Engine.defineRule({ id: '__clashProbe', mod: '__clashProbe', on: { attackResolved(s, ctx, side) { if (side === 'player') CLASHES.push(ctx.clash); } } });
function clash(att, def, mods, quirks) {
  CLASHES.length = 0;
  const s = hand([[att, 4, 2, { quirks: quirks || [] }], ['banner', 5, 5]], [[def, 3, 2], ['banner', 0, 0]], { player: Object.assign({ __clashProbe: 1 }, mods || {}) });
  const ev = go(s, 'p0', 3, 2);
  return { s, ev, k: CLASHES[0], result: ev.attack.result };
}
const CATALOG = ['twin_graves', 'stalemate_bell', 'martyrs_finger', 'great_leveller', 'cartographers_eye', 'beggars_crown', 'forgotten_regiment',
  'borrowed_uniform', 'cowards_medal', 'childrens_crusade', 'old_collar', 'gospel_of_rebirth', 'spool_black_wire', 'watchmans_reel'];
// The Travelling Snare became a tactic (docs/ENGINE_REWORK.md 9.1): its rule and flag are the catalog's still (test/tactics.test.js).

/* ---------- The clash record ---------- */
test('the clash record names what decided a fight and the ranks it was fought at', () => {
  assert.deepEqual([clash('major', 'major').k.kind, clash('major', 'major').result], ['tie', 'both']);
  assert.deepEqual(clash('major', 'colonel').k, { ra: 4, rd: 5, kind: 'rank' });
  assert.equal(clash('colonel', 'major').k.kind, 'rank');
  assert.equal(clash('assassin', 'warlord').k.kind, 'strike');
  assert.equal(clash('major', 'mine').k.kind, 'trap');
  assert.equal(clash('major', 'banner').k.kind, 'capture');
  assert.equal(clash('major', 'martyr').k.kind, 'revenge');
  assert.equal(clash('major', 'major', {}, ['steady']).k.kind, 'tieWon');
  assert.equal(clash('major', 'major', {}, ['steady']).result, 'attacker');
  // The Old Post’s Standard decides equal ranks (your major fights at 5 against the 5): a tie won, the horrors'.
  assert.deepEqual([clash('major', 'colonel', { gildedStandard: 1 }).k.kind, clash('major', 'colonel', { gildedStandard: 1 }).result], ['tieWon', 'defender']);
  assert.deepEqual(Object.keys(Engine.explain('major', 'major', {})).sort(), ['by', 'result'], 'explain is as it was');
  // Ironclad's converted tie is not a genuine one.
  const iron = clash('captain', 'colonel', {}, []);
  assert.equal(iron.k.kind, 'rank');
});

test('the clash record is never on the event, in a view or in a save', () => {
  const { s, ev } = clash('major', 'captain', { greatLeveller: 1 });
  const text = JSON.stringify(ev);
  assert.ok(!/"clash"/.test(text) && !/levelled/.test(text), 'the event holds no clash');
  assert.ok(!/levelled/.test(JSON.stringify(Engine.viewFor(s, 'enemy'))) && !/levelled/.test(JSON.stringify(Engine.viewFor(s, 'player'))));
  assert.ok(!/levelled/.test(JSON.stringify(s)), 'the game holds no clash');
  // The horrors' search decides without a record: outcome builds nothing.
  assert.equal(Engine.outcome('major', 'captain', { attMods: Object.assign({}, Engine.MOD_DEFAULTS, { greatLeveller: 1 }) }), 'both');
});

/* ---------- The flags ---------- */
test('every catalog relic has a flag of its own, is dealt only while it is on, and plays only while it is on', () => {
  for (const id of CATALOG) {
    const R = C.RELICS[id];
    assert.ok(R && R.flag, id);
    assert.equal(Engine.XFLAGS[R.flag].group, 'catalog', id);
    assert.equal(Engine.CATALOG_RELICS[id], R.flag);
    assert.ok(R.stack && R.stack.kind && typeof R.stack.line(2) === 'string', id + ' says how copies stack');
    assert.ok(R.icon && R.icon !== 'r_unknown', id);
  }
  // Under the classic rules no catalog relic is dealt; in the base game each waits for its own flag.
  const plain = Run.newRun({ seed: 4, start: 'grandarmy', flags: ['classic'] });
  assert.deepEqual(Run.relicPool(plain).filter(id => C.RELICS[id].flag), [], 'the classic rules: no catalog relic dealt');
  const base = Run.newRun({ seed: 4, start: 'grandarmy' });
  assert.ok(Run.relicPool(base).indexOf('twin_graves') >= 0, 'the base game deals the catalog');
  const noGraves = Run.newRun({ seed: 4, start: 'grandarmy', flags: ['-twinGraves'] });
  assert.ok(Run.relicPool(noGraves).indexOf('twin_graves') < 0, 'its own flag named off, it is not dealt');
  const on = Run.newRun({ seed: 4, start: 'grandarmy', flags: ['group:catalog'] });
  assert.equal(on.flags.grants, 1, 'the catalog leans on the grant system');
  for (const id of CATALOG) assert.equal(on.flags[C.RELICS[id].flag], 1, id);
  assert.ok(Run.relicPool(on).indexOf('twin_graves') >= 0);
  // 'all' holds every flag, the catalog's included.
  const all = Run.newRun({ seed: 4, start: 'grandarmy', flags: ['all'] });
  for (const id of CATALOG) assert.equal(all.flags[C.RELICS[id].flag], 1, id);
  // A held catalog relic whose flag is off gives nothing; with the flag it plays; without any flags given (a fight set
  // up by hand) it plays.
  assert.equal(C.relicEffects(['twin_graves'], null, {}).mods.twinGraves, undefined);
  assert.equal(C.relicEffects(['twin_graves'], null, { twinGraves: 1 }).mods.twinGraves, 1);
  assert.equal(C.relicEffects(['twin_graves', 'twin_graves']).mods.twinGraves, 2);
  plain.relics.push('twin_graves');
  assert.equal(Run.effects(plain).mods.twinGraves, undefined);
  noGraves.relics.push('twin_graves');
  assert.equal(Run.effects(noGraves).mods.twinGraves, undefined);
  on.relics.push('twin_graves');
  assert.equal(Run.effects(on).mods.twinGraves, 1);
});

test('an expedition relic is dealt only to its expedition, and a relic that needs something only to an army that has it', () => {
  const flags = ['group:catalog'];
  const pool = start => { const r = Run.newRun({ seed: 6, start, flags }); r.act = 3; return Run.relicPool(r); };
  const ga = pool('grandarmy'), kennel = pool('kennel'), watch = pool('watch'), order = pool('order');
  assert.ok(kennel.indexOf('old_collar') >= 0 && ga.indexOf('old_collar') < 0);
  assert.ok(watch.indexOf('spool_black_wire') >= 0 && watch.indexOf('watchmans_reel') >= 0 && ga.indexOf('spool_black_wire') < 0);
  assert.ok(order.indexOf('gospel_of_rebirth') >= 0 && ga.indexOf('gospel_of_rebirth') < 0);
  assert.ok(order.indexOf('borrowed_uniform') >= 0, 'the Order raises its fallen');
  assert.ok(ga.indexOf('borrowed_uniform') < 0, 'the Grand Army has nothing that rises');
  const r = Run.newRun({ seed: 6, start: 'grandarmy', flags });
  assert.equal(Run.needsMet(r, 'traps'), r.army.some(u => u.type === 'mine'));
  r.army = r.army.filter(u => u.type !== 'mine');
  assert.equal(Run.relicPool(r).indexOf('travelling_snare'), -1, 'no trap, no Snare');
  r.army = r.army.filter(u => Engine.INFO[u.type].rank !== 1);
  assert.equal(Run.relicPool(r).indexOf('childrens_crusade'), -1, 'no rank 1, no Banner');
});

/* ---------- Batch A ---------- */
test('Twin Graves: an ordinary tie pays 6 silver a copy; a win, a loss and a revenge pay nothing', () => {
  const one = clash('major', 'major', { twinGraves: 1 });
  assert.deepEqual(fired(one.ev, 'twinGraves').map(e => e.data.silver), [6]);
  assert.deepEqual(fired(clash('major', 'major', { twinGraves: 3 }).ev, 'twinGraves').map(e => e.data.silver), [18]);
  assert.equal(fired(clash('major', 'colonel', { twinGraves: 1 }).ev, 'twinGraves').length, 0);
  assert.equal(fired(clash('colonel', 'major', { twinGraves: 1 }).ev, 'twinGraves').length, 0);
  assert.equal(fired(clash('major', 'martyr', { twinGraves: 1 }).ev, 'twinGraves').length, 0, 'a revenge is no tie');
  assert.equal(fired(clash('major', 'major', {}).ev, 'twinGraves').length, 0, 'not held');
  // A levelled tie pays.
  assert.deepEqual(fired(clash('major', 'captain', { twinGraves: 1, greatLeveller: 1 }).ev, 'twinGraves').map(e => e.data.silver), [6]);
  // The entry is the holder's alone.
  assert.equal(fired(one.ev, 'twinGraves')[0].seen, 'owner');
});

test('The Town Common Bell: once a round, a fight at equal ranks restores 2 sanity a copy', () => {
  const s = hand([['major', 4, 2], ['major', 4, 3], ['banner', 5, 5]], [['major', 3, 2], ['major', 3, 3], ['banner', 0, 0]], { player: { stalemateBell: 2 } });
  const ev = go(s, 'p0', 3, 2);
  assert.deepEqual(fired(ev, 'stalemateBell').map(e => e.data.sanity), [4]);
  // The same round: nothing more.
  s.turn = 'player';
  assert.equal(fired(go(s, 'p1', 3, 3), 'stalemateBell').length, 0);
  // A tie won by Steady rings too.
  assert.equal(fired(clash('major', 'major', { stalemateBell: 1 }, ['steady']).ev, 'stalemateBell').length, 1);
  assert.equal(fired(clash('major', 'colonel', { stalemateBell: 1 }).ev, 'stalemateBell').length, 0);
  // Next round it rings again.
  const t = hand([['major', 4, 2], ['major', 4, 3], ['banner', 5, 5]], [['major', 3, 2], ['major', 3, 3], ['banner', 0, 0]], { player: { stalemateBell: 1 } });
  go(t, 'p0', 3, 2);
  t.turn = 'player'; t.turnCount++;
  assert.equal(fired(go(t, 'p1', 3, 3), 'stalemateBell').length, 1);
});

test('The Second-Prize Rosette: a defeat by exactly one rank pays 6 silver, the first two in each fight (two more a copy), attacking, attacked or drawn back', () => {
  assert.deepEqual(fired(clash('major', 'colonel', { narrowDefeat: 1 }).ev, 'narrowDefeat').map(e => e.data.silver), [6]);
  assert.equal(fired(clash('major', 'captain', { narrowDefeat: 1 }).ev, 'narrowDefeat').length, 0, 'two ranks is not narrow');
  assert.equal(fired(clash('assassin', 'runner', { narrowDefeat: 1 }).ev, 'narrowDefeat').length, 1);
  // Three defeats in one fight: two pay with one copy, three with two.
  const three = n => {
    const s = hand([['major', 4, 0], ['major', 4, 2], ['major', 4, 3], ['banner', 5, 5]], [['colonel', 3, 0], ['colonel', 3, 2], ['colonel', 3, 3], ['banner', 0, 5]], { player: { narrowDefeat: n } });
    let paid = 0;
    for (const [id, c] of [['p0', 0], ['p1', 2], ['p2', 3]]) { s.turn = 'player'; paid += fired(go(s, id, 3, c), 'narrowDefeat').length; }
    return paid;
  };
  assert.equal(three(1), 2);
  assert.equal(three(2), 3);
  // Attacked: a horror's colonel beats your major.
  const s = hand([['major', 4, 2], ['banner', 5, 5]], [['colonel', 3, 2], ['banner', 0, 0]], { player: { narrowDefeat: 1 } });
  s.turn = 'enemy';
  assert.equal(fired(go(s, 'e0', 4, 2), 'narrowDefeat').length, 1);
  // Drawn back: a loss all the same.
  const w = clash('major', 'colonel', { narrowDefeat: 1, anyWithdraw: 1 });
  assert.equal(w.result, 'withdrew');
  assert.equal(fired(w.ev, 'narrowDefeat').length, 1);
});

test('The Martyr’s Finger: a horror that wins by exactly two ranks fights two lower for the rest of the fight, each horror once a copy', () => {
  const s = hand([['sapper', 4, 2], ['major', 4, 3], ['sapper', 5, 2], ['banner', 5, 5]], [['colonel', 3, 2], ['banner', 0, 0]], { player: { martyrsFinger: 1 } });
  const ev = go(s, 'p0', 3, 2);
  assert.equal(ev.attack.result, 'defender');
  assert.equal(fired(ev, 'martyrsFinger').length, 1);
  assert.equal(Engine.byId(s, 'e0').combatMark.finger, -2);
  // The colonel now fights at 3: your major beats it.
  s.turn = 'player';
  assert.equal(Engine.outcome('major', 'colonel', Engine.fightOpts(s, 'p1', 'e0')), 'attacker');
  // Each horror once: a second sapper meeting it at 3 ties, and nothing more is marked.
  const t = hand([['sapper', 4, 2], ['sapper', 5, 2], ['banner', 5, 5]], [['colonel', 3, 2], ['banner', 0, 0]], { player: { martyrsFinger: 1 } });
  go(t, 'p0', 3, 2);
  t.turn = 'player';
  t.pieces[0].alive = false;
  Engine.byId(t, 'e0').combatMark.finger = 0;   // as if the colonel were still at 5
  const again = go(t, 'p1', 4, 2);
  assert.equal(fired(again, 'martyrsFinger').length, 0);
  assert.equal(fired(clash('sapper', 'colonel', { martyrsFinger: 2 }).ev, 'martyrsFinger').length, 1);
  assert.equal(fired(clash('runner', 'colonel', { martyrsFinger: 1 }).ev, 'martyrsFinger').length, 0, 'three ranks is not two');
});

test('The Wrenhaven Spirit Level: ranks exactly two apart tie, either way; each copy widens it; strikes, traps and revenges stand; tie claims may win it', () => {
  const L = { greatLeveller: 1 };
  assert.deepEqual([clash('major', 'captain', L).result, clash('major', 'captain', L).k.kind], ['both', 'levelled']);
  assert.equal(clash('captain', 'major', L).result, 'both', 'your higher rank ties too');
  assert.equal(clash('major', 'warlord', L).result, 'defender', 'three apart');
  assert.equal(clash('major', 'warlord', { greatLeveller: 2 }).result, 'both');
  assert.equal(clash('major', 'colonel', L).result, 'defender', 'one apart');
  assert.equal(clash('assassin', 'warlord', L).result, 'attacker', 'the strike wins');
  assert.equal(clash('runner', 'mine', L).result, 'defender', 'a trap is a trap');
  assert.equal(clash('sapper', 'martyr', L).k.kind, 'revenge');
  assert.equal(clash('major', 'captain', L, ['steady']).result, 'attacker', 'Steady wins the levelled tie');
  // The Old Post’s Standard gives every tie to the other side: your major fights at 5 against the 7.
  assert.equal(clash('major', 'warlord', Object.assign({ gildedStandard: 1 }, L)).result, 'defender');
  // Without it, as before.
  assert.equal(clash('major', 'captain', {}).result, 'defender');
  // The Spirit Level and the Finger never meet: a two-rank fight is a tie.
  assert.equal(fired(clash('sapper', 'colonel', { greatLeveller: 1, martyrsFinger: 1 }).ev, 'martyrsFinger').length, 0);
});

/* ---------- Batch B ---------- */
test('The Cartographer’s Eye: two hidden horror movers revealed as the fight starts (two more a copy), never a trap or the Volume', () => {
  const hidden = { revealed: false, seen: null };
  const build = n => hand([['major', 5, 0], ['banner', 5, 5]],
    [['mine', 0, 1, hidden], ['banner', 0, 0, hidden], ['major', 1, 0, hidden], ['runner', 1, 2, hidden], ['seer', 1, 3, hidden], ['colonel', 1, 5, hidden], ['sapper', 0, 5, hidden]], { player: { cartographersEye: n } });
  const s = build(1), ev = { fired: [], reveals: [], notes: [] };
  Engine.withEvent(s, ev, () => Engine.fire(s, 'fightStart', { side: 'player' }));
  const shown = s.pieces.filter(p => p.owner === 'enemy' && p.revealed);
  assert.equal(shown.length, 2);
  assert.ok(shown.every(p => Engine.INFO[p.type].mover));
  assert.deepEqual(fired(ev, 'cartographersEye')[0].data, { n: 2 });
  const t = build(3);
  Engine.withEvent(t, { fired: [], reveals: [], notes: [] }, () => Engine.fire(t, 'fightStart', { side: 'player' }));
  assert.equal(t.pieces.filter(p => p.owner === 'enemy' && p.revealed).length, 5, 'all five movers, never the trap or the Volume');
});

test('The Borrowed Uniform and the Tide-Line Gospel: a soldier that rises again fights higher', () => {
  const s = hand([['major', 4, 2], ['major', 4, 3], ['banner', 5, 5]], [['captain', 3, 2], ['colonel', 0, 5], ['banner', 0, 0]], { player: { borrowedUniform: 1, gospelOfRebirth: 1 } });
  for (const id of ['p0', 'p1']) Object.assign(Engine.byId(s, id), { alive: false });
  Engine.enterPiece(s, 'player', 'p0', { at: [4, 2] });
  Engine.enterPiece(s, 'player', 'p1', { at: [4, 3] });
  const a = Engine.byId(s, 'p0'), b = Engine.byId(s, 'p1');
  assert.deepEqual([a.combatMark.uniform, a.combatMark.rebirth], [2, 1]);
  assert.equal(b.combatMark.uniform, undefined, 'only the first of yours to rise, with one copy');
  // 4 + 2 + 1 against the 6: the risen major wins, and the uniform is spent.
  const ev = go(s, 'p0', 3, 2);
  assert.equal(ev.attack.result, 'attacker');
  assert.equal(a.combatMark.uniform, 0);
  assert.equal(a.combatMark.rebirth, 1, 'the Gospel stays for the fight');
  // The Gospel adds a rank for each rise, up to three a copy.
  for (let i = 0; i < 4; i++) { b.alive = false; Engine.enterPiece(s, 'player', 'p1'); }
  assert.equal(b.combatMark.rebirth, 3);
});

test('The Orphanage Banner and the Coward’s Medal record a soldier’s fight; the run teaches the ability after it', () => {
  // A rank 1 that wins by its rank (Steady on a tie) is recorded once.
  const won = clash('assassin', 'martyr', { childrensCrusade: 1 }, ['steady']);
  assert.equal(won.k.kind, 'revenge', 'a martyr takes its killer: no win by rank');
  const s = hand([['assassin', 4, 2, { quirks: ['steady'] }], ['banner', 5, 5]], [['assassin', 3, 2], ['banner', 0, 0]], { player: { childrensCrusade: 1 } });
  const ev = go(s, 'p0', 3, 2);
  assert.equal(ev.attack.result, 'attacker');
  assert.deepEqual(s.memo.player.childrensCrusade, { p0: 1 });
  assert.equal(fired(clash('assassin', 'warlord', { childrensCrusade: 1 }).ev, 'childrensCrusade').length, 0, 'a strike is no win by rank');
  // A draw-back from a losing attack is recorded for the Medal.
  const w = clash('major', 'colonel', { cowardsMedal: 1, anyWithdraw: 1 });
  assert.deepEqual(w.s.memo.player.cowardsMedal, { p0: 1 });

  // After the fight: the Medal counts distinct fights, the Banner teaches on a win.
  const run = Run.newRun({ seed: 8, start: 'grandarmy', flags: ['group:catalog'] });
  run.relics.push('cowards_medal', 'childrens_crusade');
  const u = run.army.find(x => x.type === 'assassin') || run.army[0];
  const before = u.quirks.length;
  const g = { pieces: [{ id: 'p0', owner: 'player', unit: u.uid, type: u.type, alive: true }], memo: { player: { cowardsMedal: { p0: 1 }, childrensCrusade: { p0: 1 } } } };
  const summary = { quirks: [] };
  Run.catalogAfterFight(run, g, false, summary);
  assert.equal(u.dev.medal, 1);
  assert.equal(u.quirks.length, before, 'the Banner teaches nothing for a lost fight');
  Run.catalogAfterFight(run, g, false, summary);
  Run.catalogAfterFight(run, g, false, summary);
  assert.equal(u.dev.medal, 0);
  assert.equal(u.quirks.length, before + 1, 'the third fight teaches the Medal’s ability');
  Run.catalogAfterFight(run, { pieces: g.pieces, memo: { player: { childrensCrusade: { p0: 1 } } } }, true, summary);
  assert.equal(u.quirks.length, before + 2, 'a won fight teaches the Banner’s');
  assert.ok(summary.quirks.every(x => x.quirk && C.QUIRKS[x.quirk]));
  // Without the flags nothing is taught: the classic rules, and the base game with only its own flag named off.
  for (const flags of [['classic'], ['-childrensCrusade']]) {
    const plain = Run.newRun({ seed: 8, start: 'grandarmy', flags });
    plain.relics.push('childrens_crusade');
    const v = plain.army[0], n0 = v.quirks.length;
    Run.catalogAfterFight(plain, { pieces: [{ id: 'p0', owner: 'player', unit: v.uid, type: v.type, alive: true }], memo: { player: { childrensCrusade: { p0: 1 } } } }, true, { quirks: [] });
    assert.equal(v.quirks.length, n0, flags.join());
  }
  // A save keeps the counts.
  const back = Run.sanitize(JSON.parse(JSON.stringify(run)));
  assert.deepEqual(back.army.find(x => x.uid === u.uid).dev, u.dev);
});

test('The Old Collar: a Kennel dog of rank 1 or 2 standing at the end of three won fights learns an ability', () => {
  const run = Run.newRun({ seed: 5, start: 'kennel', flags: ['group:catalog'] });
  run.relics.push('old_collar');
  const u = run.army.find(x => Engine.INFO[x.type].rank <= 2 && Engine.INFO[x.type].mover);
  const before = u.quirks.length;
  const g = alive => ({ pieces: [{ id: 'p0', owner: 'player', unit: u.uid, type: u.type, alive }], memo: { player: {} } });
  Run.catalogAfterFight(run, g(true), true, { quirks: [] });
  Run.catalogAfterFight(run, g(false), true, { quirks: [] });
  Run.catalogAfterFight(run, g(true), false, { quirks: [] });
  assert.equal(u.dev.collar, 1, 'a fallen dog and a lost fight do not count');
  Run.catalogAfterFight(run, g(true), true, { quirks: [] });
  Run.catalogAfterFight(run, g(true), true, { quirks: [] });
  assert.equal(u.quirks.length, before + 1);
});

test('The Almshouse Crown: the first rank 1 recruited on each floor learns one more ability a copy; the start army does not', () => {
  const run = Run.newRun({ seed: 11, start: 'grandarmy', flags: ['group:catalog'] });
  const startQuirks = run.army.map(u => u.quirks.length);
  run.relics.push('beggars_crown', 'beggars_crown');
  const a = Run.recruitUnit(run, 'assassin', 0);
  assert.equal(a.quirks.length, 2);
  assert.equal(Run.recruitUnit(run, 'martyr', 0).quirks.length, 0, 'only the first on a floor');
  assert.equal(Run.recruitUnit(run, 'runner', 0).quirks.length, 0, 'a rank 2 is no rank 1');
  run.act = 2;
  assert.equal(Run.recruitUnit(run, 'martyr', 0).quirks.length, 2, 'a new floor');
  assert.deepEqual(run.army.slice(0, startQuirks.length).map(u => u.quirks.length), startQuirks);
});

test('The Drummer Boys’ Sticks: 2 sanity for each rank 1 fielded as the fight starts, at most 6 a copy', () => {
  const run = Run.newRun({ seed: 12, start: 'grandarmy', flags: ['group:catalog'] });
  run.relics.push('forgotten_regiment');
  run.sanity = 10;
  const g = { pieces: ['assassin', 'assassin', 'martyr', 'martyr', 'major'].map((type, i) => ({ id: 'p' + i, owner: 'player', type, alive: true })) };
  const sev = { fired: [] };
  Run.catalogStart(run, g, sev);
  assert.equal(run.sanity, 16);
  assert.deepEqual(sev.fired.map(e => [e.rule, e.data.sanity]), [['forgottenRegiment', 6]]);
  run.relics.push('forgotten_regiment');
  run.sanity = 10;
  Run.catalogStart(run, g, { fired: [] });
  assert.equal(run.sanity, 22, 'two copies: 4 a rank 1, at most 12');
});

test('payouts: the run pays a catalog entry’s silver and sanity once, and the entry says what was paid', () => {
  const run = Run.newRun({ seed: 13, start: 'grandarmy', flags: ['group:catalog'] });
  run.silver = 0;
  const ev = { fired: [{ rule: 'twinGraves', side: 'player', data: { silver: 6 } }, { rule: 'twinGraves', side: 'enemy', data: { silver: 6 } }, { rule: 'stalemateBell', side: 'player', data: { sanity: 2 } }] };
  run.sanity = Run.sanityMax ? Run.sanityMax(run) : run.sanity;
  const s0 = run.sanity;
  Run.catalogPay(run, ev);
  Run.catalogPay(run, ev);
  assert.equal(run.silver, 6, 'paid once, the player’s only');
  assert.equal(ev.fired[2].data.sanity, run.sanity - s0, 'what was paid');
});

/* ---------- Batch C ---------- */
test('The Travelling Snare: a trap that destroys a horror and stands may step once more a copy; a walking trap keeps a free step, once a round', () => {
  const s = hand([['mine', 4, 2], ['banner', 5, 5]], [['major', 3, 2], ['banner', 0, 0]], { player: { travellingSnare: 2 } });
  s.turn = 'enemy';
  const ev = go(s, 'e0', 4, 2);
  assert.equal(ev.attack.result, 'defender');
  assert.equal(Engine.byId(s, 'p0').moveOnce, 2);
  s.turn = 'player';
  assert.ok(Engine.movesFor(s, Engine.byId(s, 'p0')).length > 0, 'the trap may step');
  // A 3 clears the trap: nothing.
  const t = hand([['mine', 4, 2], ['banner', 5, 5]], [['sapper', 3, 2], ['banner', 0, 0]], { player: { travellingSnare: 1 } });
  t.turn = 'enemy';
  assert.equal(fired(go(t, 'e0', 4, 2), 'travellingSnare').length, 0);
  // The Gull Row Wards: the trap walks already, so it keeps a free step.
  const w = hand([['mine', 4, 2], ['banner', 5, 5]], [['major', 3, 2], ['runner', 0, 3], ['banner', 0, 0]], { player: { travellingSnare: 1, walkingWards: 1, xf_travellingSnare: 1 } });
  w.turn = 'enemy';
  go(w, 'e0', 4, 2);
  assert.deepEqual(Engine.bankOf(w, 'player').map(b => [b.src, b.by]), [['travellingSnare', 'p0']]);
});

test('Spool of Black Wire and the Watchman’s Reel: more draws of the wire', () => {
  const s = hand([['mine', 4, 0], ['mine', 4, 3], ['mine', 5, 2], ['major', 5, 4], ['banner', 5, 5]], [['major', 0, 3], ['banner', 0, 0]], { player: { layLine: 1, drawWire: 1, spoolBlackWire: 1, watchmansReel: 1 } });
  assert.equal(Engine.wireExtra(s, 'player'), 2);
  // The redraws count once the wire's own drawing is spent.
  s.uses.player.drawWire = 0;
  assert.equal(Engine.wireRedraws(s, 'player'), 2);
  // Two trap moves earn a redraw, twice a copy.
  Engine.byId(s, 'p2').moveOnce = 6;
  const steps = [[5, 1], [5, 2], [5, 1], [5, 2], [5, 1], [5, 2]];
  let earned = 0;
  for (const [r, c] of steps) { s.turn = 'player'; s.extra.player = null; s.movedThisTurn.player = []; earned += fired(go(s, 'p2', r, c), 'watchmansReel').length; }
  assert.equal(earned, 2);
  assert.equal(Engine.wireExtra(s, 'player'), 4);
});

test('the catalog’s relics stack: each copy adds to the first (stack lines name the counts)', () => {
  assert.match(C.RELICS.twin_graves.stack.line(3), /18 silver/);
  assert.match(C.RELICS.great_leveller.stack.line(3), /2 to 4 apart/);
  assert.match(C.RELICS.forgotten_regiment.stack.line(2), /4 sanity .* at most 12/);
  for (const id of CATALOG) {
    const e = C.relicEffects([id, id]);
    for (const [k, v] of Object.entries(Object.assign({}, C.RELICS[id].mods, C.RELICS[id].run))) assert.equal((e.mods[k] != null ? e.mods : e.run)[k], 2 * v, id + ' ' + k);
  }
});
