'use strict';
/* The masters' ordeals, stage 4 (docs/ORDEALS.md 4.9): the board and the bench. The Drowning Vault (the sea takes the
 * back rows at turns 20 and 40: everything there drowns with no killer, each Volume floats a row forward, shown) and
 * Turncoats (your strongest benched pieces fight for the horrors); every deck complete and every asleep twist retired;
 * the Terrors' hook as a dealing function (sealed, a second, the pairs that never stand together), off until the
 * Terrors pass. The never-misleading fights for both are in test/ordeals-honest.test.js. */
const test = require('node:test');
const assert = require('node:assert/strict');
const Engine = require('../js/engine.js');
const AI = require('../js/ai.js');
const C = require('../js/content.js');
const Run = require('../js/run.js');
const K = require('./ai-kit.js');
const { INFO } = Engine;

/* A Floor VI fight against the Mare under the Drowning Vault, in battle, the horrors to move on turn `turn` (under the
 * classic rules; under the combat rules the player's turn has its second action left). opts.combat: the fight's rules
 * (ai-kit's fightRun), {} for the classic rules. */
function vaultFight(seed, turn, opts) {
  opts = opts || {};
  const run = K.fightRun(seed, { floor: 6, kind: 'boss', boss: 'mare', ordeal: 'drowningVault', start: opts.start, relics: opts.relics, combat: opts.combat });
  // Leave room for the fixture to exercise floating and backing away without a full front row.
  for (const uid of run.fight.lineup.slice(9)) Run.benchRemove(run, uid);
  const g = K.begin(run);
  // The player moves once (any legal move); then the clock is set where the test wants it.
  if (g.turn === 'player') Engine.applyMove(g, Engine.legalMoves(g, 'player')[0]);
  g.turnCount = turn;
  return { run, g };
}
// Populate the opening denominator with pieces lost before this fixture starts.
function setFloodProgress(g, stage, short = 0) {
  const live = Engine.openingCount(g, 'player') - Engine.armyLoss(g, 'player');
  const fraction = g.mods.player.ord_drowningVault.at[stage];
  let lost = 0;
  while (lost < Math.ceil((live + lost) * fraction) - short) lost++;
  g.openingArmy.player = live + lost;
}
const onRows = (g, rows) => g.pieces.filter(p => p.alive && rows.includes(p.r));

test('the Drowning Vault: its line, plaque and state are made from its params; it is the Mare\'s, a showdown of weight 3', () => {
  const O = C.ORDEALS.drowningVault;
  assert.ok(O.built && O.showdown && O.weight === 3 && O.icon === 'o_drowningVault');
  assert.ok(C.BOSSES.mare.deck.includes('drowningVault'));
  assert.equal(C.ordealLine({ id: 'drowningVault', params: O.params }), 'The sea floods both edges when your army loses one third and then two thirds of its starting field.');
  assert.match(C.ordealLine({ id: 'drowningVault', params: O.harsh }), /loses a quarter and then half/);
  // Its turns are fixed: depth 3 does not bring it sooner.
  assert.equal(O.sooner, undefined);
  const { g } = vaultFight(3, 5);
  assert.equal(C.ordealState({ id: 'drowningVault' }, g), `The sea advances after ${Engine.vaultOf(g).next} more losses in your army.`);
  assert.equal(C.RULE_NAMES.drowningVault, 'The Drowning Vault');
});

test('the Drowning Vault: rows marked three turns ahead, then the sea takes them at the end of the horrors\' move, both sides alike', () => {
  // The classic rules (combat {}): one move a turn. The combat rules' turn end is checked below.
  const { g } = vaultFight(5, 16, { combat: {} });
  const back = g.rows - 1;
  setFloodProgress(g, 0, 1);
  assert.deepEqual(Engine.vaultOf(g).rows, [0, back]);
  const ev16 = Engine.applyMove(g, AI.chooseMove(Engine.viewFor(g, 'enemy'), { rng: Engine.makeRng(1) }));
  assert.ok(ev16.fired.some(e => e.rule === 'drowningVault' && e.data.kind === 'rising'), 'told as the rows are marked');
  assert.deepEqual(Engine.vaultOf(g).warned, [0, back]);
  // Both views see the marks and the clock (public).
  for (const side of ['player', 'enemy']) assert.deepEqual(Engine.vaultOf(Engine.viewFor(g, side)), Engine.vaultOf(g));
  assert.match(C.ordealState({ id: 'drowningVault' }, g), /advances after 1 more loss/);
  // Turn 20: the horrors move, and the sea comes in.
  if (g.turn === 'player') Engine.applyMove(g, Engine.legalMoves(g, 'player')[0]);
  setFloodProgress(g, 0);
  if (g.turn === 'player') Engine.applyMove(g, Engine.legalMoves(g, 'player')[0]);
  const mv = Engine.legalMoves(g, 'enemy').find(m => !m.attack && m.r > 0 && m.r < back);
  assert.ok(mv, 'a quiet move isolates the flood from combat');
  // Who stands on the back rows as the horrors' move ends: every piece there but a Volume drowns.
  const probe = JSON.parse(JSON.stringify(g));
  Engine.applyMove(probe, mv);
  assert.ok(probe.lakeGrid.slice(0, g.cols).every(x => x === 1) && probe.lakeGrid.slice(back * g.cols).every(x => x === 1), 'both back rows are water');
  const before = JSON.parse(JSON.stringify(g));
  const kills = Object.fromEntries(g.pieces.map(p => [p.id, p.kills || 0]));
  const ev = Engine.applyMove(g, mv);
  const flood = ev.fired.find(e => e.rule === 'drowningVault' && e.data.kind === 'flood');
  assert.ok(flood, 'the sea comes in on turn 20');
  const stood = before.pieces.filter(p => p.alive && (p.r === 0 || p.r === back) && !(p.id === mv.pieceId));
  const sides = new Set();
  for (const b of stood) {
    const p = Engine.byId(g, b.id);
    if (b.type === 'banner') {
      // The Volume floats a row toward the middle, shown, and is not marked as moved.
      assert.ok(p.alive && p.revealed, 'the Volume floats, shown');
      assert.equal(p.r, b.r === 0 ? 1 : back - 1, 'a row forward');
      assert.equal(!!p.moved, !!b.moved, 'not marked as moved');
    } else {
      assert.ok(!p.alive, `${p.id} (${p.type}) drowns`);
      assert.equal(p.killerId, null); assert.equal(p.killedBy, null);
      sides.add(p.owner);
    }
  }
  assert.deepEqual([...sides].sort(), ['enemy', 'player'], 'both sides drown');
  assert.equal(flood.data.drowned, stood.filter(b => b.type !== 'banner').length);
  // Nothing that needs a killer: no kill was credited, and the falls are counted.
  for (const p of g.pieces) assert.equal(p.kills || 0, kills[p.id]);
  const falls = side => Object.values(g.falls[side]).reduce((a, b) => a + b, 0) - Object.values(before.falls[side] || {}).reduce((a, b) => a + b, 0);
  assert.ok(falls('player') + falls('enemy') >= flood.data.drowned);
  for (let c = 0; c < g.cols; c++) for (const r of [0, back]) assert.ok(Engine.isLake(g, r, c));
  // The log says it to both sides.
  for (const o of ['player', 'enemy']) assert.match(C.firedText(Engine.firedFor(ev, o).find(e => e.rule === 'drowningVault'), o, g), /^The sea comes in\./);
  assert.deepEqual(Engine.vaultOf(g), { warned: [], flooded: [0, back], next: Math.ceil(g.openingArmy.player * 2 / 3), rows: [1, back - 1] });
});

test('the Drowning Vault under the combat rules: the sea comes in as the horrors\' turn ends, after its second action, not after its first', () => {
  for (const seed of [5, 8]) {
    const { g } = vaultFight(seed, 20);
    const back = g.rows - 1;
    assert.ok(g.mods.player.coord && g.mods.enemy.coord);
    // The player's turn: one move made (vaultFight), and End turn.
    if (g.turn === 'player') assert.ok(Engine.useAction(g, 'player', 'endTurn', null));
    assert.equal(g.turn, 'enemy');
    setFloodProgress(g, 0);
    const water = () => g.lakeGrid.slice(0, g.cols).every(x => x === 1) && g.lakeGrid.slice(back * g.cols).every(x => x === 1);
    const mv = Engine.legalMoves(g, 'enemy').find(m => !m.attack && m.r > 0 && m.r < back);
    assert.ok(mv);
    const ev1 = Engine.applyMove(g, mv);
    assert.equal(g.turn, 'enemy', 'the horrors\' turn goes on to its second action');
    assert.ok(!ev1.fired.some(e => e.rule === 'drowningVault' && e.data.kind === 'flood') && !water(), 'no sea after the first action');
    const before = JSON.parse(JSON.stringify(g));
    const ev2 = Engine.useAction(g, 'enemy', 'endTurn', null);
    assert.ok(ev2);
    assert.equal(g.turn, 'player');
    const flood = (ev2.fired || []).find(e => e.rule === 'drowningVault' && e.data.kind === 'flood');
    assert.ok(flood && water(), 'the sea comes in as the turn ends');
    // Every piece that stood on the back rows as the turn ended drowned, but a Volume, which floats a row forward.
    const stood = before.pieces.filter(p => p.alive && (p.r === 0 || p.r === back));
    for (const b of stood) {
      const p = Engine.byId(g, b.id);
      if (b.type === 'banner') assert.ok(p.alive && p.revealed && p.r === (b.r === 0 ? 1 : back - 1));
      else assert.ok(!p.alive, `${p.id} (${p.type}) drowns`);
    }
    assert.equal(flood.data.drowned, stood.filter(b => b.type !== 'banner').length);
    assert.deepEqual(Engine.vaultOf(g).flooded, [0, back]);
  }
});

test('the Drowning Vault: at turn 40 the rows before them go too; the Volume floats again, and risings use the nearest dry row', () => {
  // The classic rules (combat {}): one move a turn.
  const { g } = vaultFight(8, 20, { combat: {} });
  const back = g.rows - 1, inner = back - 2;
  setFloodProgress(g, 0);
  Engine.applyMove(g, AI.chooseMove(Engine.viewFor(g, 'enemy'), { rng: Engine.makeRng(3) }));
  assert.deepEqual(Engine.vaultOf(g).flooded, [0, back]);
  if (g.phase !== 'battle') return;
  if (g.turn === 'player') Engine.applyMove(g, Engine.legalMoves(g, 'player')[0]);
  setFloodProgress(g, 1);
  if (g.phase === 'battle' && g.turn === 'player') Engine.applyMove(g, Engine.legalMoves(g, 'player')[0]);
  if (g.phase !== 'battle') return;
  Engine.applyMove(g, AI.chooseMove(Engine.viewFor(g, 'enemy'), { rng: Engine.makeRng(4) }));
  assert.deepEqual(Engine.vaultOf(g).flooded, [0, back, 1, back - 1]);
  assert.equal(Engine.vaultOf(g).next, null);
  assert.equal(C.ordealState({ id: 'drowningVault' }, g), 'The sea has taken all it will.');
  for (const p of g.pieces.filter(q => q.alive)) assert.ok(p.r >= 2 && p.r <= inner, `${p.id} stands on dry ground`);
  for (const b of g.pieces.filter(q => q.type === 'banner')) { assert.ok(b.alive && b.revealed); assert.ok(b.r === 2 || b.r === inner, 'two rows forward by now'); }
  // A fallen piece that stands up again (a mend, a raise) stands on the nearest dry row of its side.
  for (const side of ['enemy', 'player']) {
    const dead = g.pieces.find(p => p.owner === side && !p.alive && p.type !== 'banner');
    if (!dead) continue;
    const id = Engine.enterPiece(g, side, dead.id);
    if (!id) continue;
    assert.equal(dead.r, side === 'enemy' ? 2 : inner, `${side} rises on the nearest dry row`);
    assert.ok(!Engine.isLake(g, dead.r, dead.c));
  }
  // The Eyes of Floor VI never flood away: they stand in the middle rows.
  for (const [r] of g.eyes || []) assert.ok(r >= 2 && r <= inner);
});

test('the Drowning Vault: a Volume with its row ahead full floats to the nearest empty square; the Fallen Officer’s Sword does not answer the sea', () => {
  // 6x6, no water: the horrors' Volume on row 0 with its square ahead taken; one of yours, an officer, on row 5 with a
  // piece beside it (the Fallen Officer’s Sword would arm it if anyone had killed the officer).
  const s = K.position(
    [{ type: 'captain', r: 5, c: 2 }, { type: 'runner', r: 5, c: 3 }, { type: 'banner', r: 4, c: 0 }, { type: 'warlord', r: 3, c: 4 }],
    [{ type: 'banner', r: 0, c: 2 }, { type: 'mine', r: 1, c: 2 }, { type: 'seer', r: 0, c: 4 }, { type: 'warlord', r: 2, c: 0 }],
    { mods: { player: { vengeance: 1 } }, turn: 20 });
  s.ordeals = [{ id: 'drowningVault', params: { at: [1 / 3, 2 / 3] }, side: 'player' }];
  s.mods.player.ord_drowningVault = { at: [1 / 3, 2 / 3] };
  setFloodProgress(s, 0);
  s.turn = 'enemy';
  const mv = Engine.legalMoves(s, 'enemy').find(m => m.pieceId === s.pieces.find(p => p.owner === 'enemy' && p.type === 'warlord').id && !m.attack);
  const ev = Engine.applyMove(s, mv);
  assert.ok(ev.fired.some(e => e.rule === 'drowningVault' && e.data.kind === 'flood'));
  const vol = s.pieces.find(p => p.owner === 'enemy' && p.type === 'banner');
  assert.deepEqual([vol.r, vol.c], [1, 3], 'straight ahead is taken: the nearest, then toward the centre');
  assert.ok(vol.revealed && !vol.moved);
  const cap = s.pieces.find(p => p.owner === 'player' && p.type === 'captain');
  assert.ok(!cap.alive, 'your officer on the back row drowns');
  assert.ok(!(s.memo.player.vengeance), 'no one to avenge: The Fallen Officer’s Sword does not arm');
  assert.ok(!s.pieces.find(p => p.owner === 'enemy' && p.type === 'seer').alive);
});

test('the Drowning Vault: the horrors keep their pieces off a row the sea takes soon (a term of their own, from public facts)', () => {
  const { run, g } = vaultFight(5, 18);
  setFloodProgress(g, 0, 1);
  const P = Run.aiProfile(run);
  assert.ok(P, 'the horrors play with a profile');
  g.turn = 'enemy';
  const vv = Engine.viewFor(g, 'enemy');
  const ctl = JSON.parse(JSON.stringify(vv));
  delete ctl.mods.player.ord_drowningVault;
  const a = AI.scoreMoves(vv, { profile: P, noise: false }), b = AI.scoreMoves(ctl, { profile: P, noise: false });
  // A step off the back row (row 0) toward the middle is worth more with the sea coming than without it.
  const key = m => `${m.pieceId}>${m.r},${m.c}`;
  const off = a.filter(x => { const p = vv.pieces.find(q => q.id === x.m.pieceId); return p && p.r === 0 && x.m.r === 1 && !x.m.attack; });
  assert.ok(off.length, 'some piece can step off the back row');
  for (const x of off) { const y = b.find(z => key(z.m) === key(x.m)); assert.ok(x.s > y.s, `${key(x.m)}: ${x.s} vs ${y.s}`); }
  // With no profile (the reference scorer) nothing changes.
  const r1 = AI.scoreMoves(vv, { noise: false }), r2 = AI.scoreMoves(ctl, { noise: false });
  assert.deepEqual(r1.map(x => x.s), r2.map(x => x.s));
});

test('Turncoats: the bench\'s strongest (abilities aside, then rank, then the newest) join the host on top of what the lineup buys', () => {
  const O = C.ORDEALS.turncoats;
  assert.ok(O.built && O.icon === 'o_turncoats' && O.weight === 2 && C.BOSSES.climber.deck.includes('turncoats'));
  assert.equal(C.ordealLine({ id: 'turncoats', params: O.params }), 'Your three strongest benched pieces fight for the horrors, without their abilities.');
  assert.equal(C.ordealLine({ id: 'turncoats', params: O.harsh }), 'Your five strongest benched pieces fight for the horrors, with their abilities.');
  const run = K.fightRun(21, { floor: 5, kind: 'boss', boss: 'climber', ordeal: 'turncoats' });
  // A heavy bench: two 7s (the newer first among equals), a 6 with a rare ability, a 5 and a trap.
  const w1 = Run.addUnit(run, 'warlord'), cap6 = Run.addUnit(run, 'captain'), w2 = Run.addUnit(run, 'warlord');
  Run.addUnit(run, 'colonel'); Run.addUnit(run, 'mine');
  const uid = x => (typeof x === 'string' ? x : x.uid);
  const U = id => run.army.find(u => u.uid === uid(id));
  U(cap6).quirks.push(Object.keys(C.QUIRKS).find(q => C.QUIRKS[q].tier === 3 && !C.QUIRKS[q].curse) || 'wary');
  const f = run.fight;
  const tc = Run.turncoatsNow(run, f.lineup);
  assert.deepEqual(tc.map(u => u.type), ['warlord', 'warlord', 'captain']);
  assert.equal(tc[0].uid, uid(w2), 'the newest first among equals');
  // The host is the lineup's build, then the turncoats; a full host gives up its weakest movers for them.
  const ords = f.ordeals;
  f.ordeals = [];
  const plain = Run.hostFor(run);
  f.ordeals = ords;
  const host = Run.hostFor(run);
  assert.equal(host.warlord, (plain.warlord || 0) + 2);
  assert.ok(Engine.armySize(host) <= Run.capacity(5), 'fits its squares');
  const lost = Object.keys(plain).filter(t => (host[t] || 0) < plain[t]);
  for (const t of lost) assert.ok(INFO[t].mover && Engine.STRENGTH[t] <= Engine.STRENGTH.captain, `${t} gave up its place`);
  // The box says what would turn now, and the lineup changes it: field a 7 and the next on the bench turns instead.
  assert.ok(Run.masterRules(run, 5).some(l => /^Would turn now: your .+ \(7\)/.test(l)));
  const out = f.lineup.find(u => U(u).type !== 'warlord' && U(u).type !== 'mine');
  Run.benchSwap(run, out, uid(w2));
  assert.deepEqual(Run.turncoatsNow(run, f.lineup).map(u => u.uid), [uid(w1), uid(cap6), Run.turncoatsNow(run, f.lineup)[2].uid]);
  assert.equal(Run.previewGame(run).turned.list.length, 3, 'the lineup step shows them');
  assert.match(C.ordealState({ id: 'turncoats' }, Run.previewGame(run)), /^Turned: your /);
});

test('Turncoats: in the fight they are pieces of the horrors\' kind, counted, without abilities, in no view, and no kill is credited for one', () => {
  for (const grants of [true, false]) {
    const run = K.fightRun(22, { floor: 5, kind: 'boss', boss: 'climber', ordeal: 'turncoats' });
    if (!grants) Run.setFlags(run, ['-horrorGrants']);
    for (const t of ['warlord', 'captain', 'colonel']) Run.addUnit(run, t);
    const cap = run.army.find(u => u.type === 'captain' && run.fight.lineup.indexOf(u.uid) < 0);
    cap.quirks.push('wary');
    const before = run.army.map(u => u.uid).sort();
    const g = K.begin(run);
    const ids = Object.keys(g.turned.ids);
    assert.equal(ids.length, 3);
    for (const id of ids) {
      const p = Engine.byId(g, id);
      assert.equal(p.owner, 'enemy');
      // Stripped of its own abilities. Under the base rules the horrors' grants (horrorGrants, js/expansions.js) give a
      // master's strongest horror Relentless and its next Readied Blade, and a turncoat may be one of them: it fights as
      // its kind fights for anyone (docs/ORDEALS.md 3.20), and both are printed rules. With that flag off, nothing.
      const own = (p.quirks || []).filter(q => !(grants && (q === 'relentless' || q === 'readiedBlade')));
      assert.deepEqual(own, [], 'stripped of its abilities');
      assert.equal(p.type, run.army.find(u => u.uid === g.turned.ids[id]).type);
    }
    // The army list is exact: every horror on the board is counted.
    const count = {};
    for (const p of g.pieces.filter(q => q.owner === 'enemy')) count[p.type] = (count[p.type] || 0) + 1;
    assert.deepEqual(count, Object.fromEntries(Object.entries(g.armies.enemy).filter(([, n]) => n > 0)));
    for (const side of ['player', 'enemy']) assert.ok(!('turned' in Engine.viewFor(g, side)), 'in no view');
    assert.ok(g.mods.enemy.ord_turncoats, 'held by the horrors');
    // The battle begins with the log naming them, to you in your own words.
    assert.equal(run.fight.fired['turncoats|enemy'], 1);
    assert.match(C.firedText({ rule: 'turncoats', side: 'enemy', ids: [], data: { kind: 'turned', types: ['warlord', 'captain'] } }, 'player', g), /^Turncoats: your .+ and your .+ fight for the horrors\.$/);
    // Destroying one earns no kill: one of yours "took" a turncoat; the fight ends; the kill is not credited.
    const q = Engine.byId(g, ids[0]), k = g.pieces.find(p => p.owner === 'player' && p.alive && p.unit && p.unit !== 'tome' && INFO[p.type].mover);
    const u = run.army.find(x => x.uid === k.unit), k0 = u.kills;
    // (The kill is counted as the engine counts one, Engine.credit: a turncoat's apart, so a later trade cannot hide it.)
    q.alive = false; q.killerId = k.id; q.killedBy = k.type; Engine.credit(g, k, q);
    g.phase = 'over'; g.winner = 'player'; g.reason = 'banner';
    Run.endFight(run);
    assert.equal(u.kills, k0, 'no kill for one of your own');
    // They come back to your roster: nothing left it.
    assert.deepEqual(run.army.map(x => x.uid).sort(), before);
  }
});

test('Turncoats: the harsh form turns five, with their abilities (data for the Terrors)', () => {
  const run = K.fightRun(23, { floor: 5, kind: 'boss', boss: 'climber', ordeal: 'turncoats' });
  for (const t of ['warlord', 'captain', 'colonel', 'major', 'sapper']) Run.addUnit(run, t);
  run.army.find(u => u.type === 'warlord' && run.fight.lineup.indexOf(u.uid) < 0).quirks.push('wary');
  run.fight.ordeals = [{ id: 'turncoats', params: C.ORDEALS.turncoats.harsh, side: 'enemy' }];
  const g = K.begin(run);
  assert.equal(g.turned.list.length, 5);
  assert.ok(Object.keys(g.turned.ids).some(id => (Engine.byId(g, id).quirks || []).includes('wary')), 'abilities kept');
});

test('every deck is complete and every asleep twist retired; the masters\' texts speak of no twist', () => {
  for (const [id, b] of Object.entries(C.BOSSES)) {
    assert.ok(b.deck.length >= 2 && b.deck.every(o => C.ORDEALS[o] && C.ORDEALS[o].built), id);
    assert.deepEqual((b.twists || []).filter(t => t.kind !== 'climb'), [], id);
    assert.ok(!/every (second|third|fourth|fifth|\d+(st|nd|rd|th)) turn/i.test(b.text), `${id}: ${b.text}`);
    assert.equal(C.bossText(b), b.text);
  }
  assert.equal(Object.values(C.ORDEALS).filter(o => o.built).length, 26);
  // Every descent: every master brings one, and none runs an asleep twist.
  for (let seed = 1; seed <= 40; seed++) {
    const run = Run.newRun({ seed });
    for (const act of [1, 2, 3, 4, 5, 6]) {
      const m = Run.masterPlan(run, act);
      assert.equal(m.ordeals.length, 1, `${seed} ${act}`);
      assert.deepEqual(m.twists.filter(t => t.kind !== 'climb'), []);
      assert.ok(!Run.masterRules(run, act).some(l => /^Asleep:/.test(l)));
    }
  }
});

test('the ordeals\' reserves dealt: sealed, a second, the true one always among those named, never a pair that may not stand together', () => {
  assert.deepEqual(C.ORDEAL_TERRORS, { seal: 'sealed', second: 'two' });
  let seconds = 0;
  for (let seed = 1; seed <= 150; seed++) {
    const run = Run.newRun({ seed });
    assert.equal(run.terror, 0);
    for (const act of [1, 2, 3, 4, 5, 6]) {
      const t0 = Run.ordealsAtTerror(run, act, []), t3 = Run.ordealsAtTerror(run, act, ['sealed']), t5 = Run.ordealsAtTerror(run, act, ['sealed', 'two']);
      assert.deepEqual(t0.map(o => o.id), Run.ordealsFor(run, act).map(o => o.id), 'no reserve is the game as it is');
      assert.ok(t0.every(o => !o.sealed) && t3.every(o => o.sealed) && t5.every(o => o.sealed));
      assert.equal(t3.length, 1);
      for (const o of t5) assert.ok(o.deck.includes(o.id), `${seed} ${act}: the sealed ${o.id} is among those named`);
      if (t5.length === 2) {
        seconds++;
        assert.ok(Run.ordealPairOk(t5[0].id, t5[1].id, run.bosses[act]), `${t5[0].id} with ${t5[1].id}`);
        assert.notEqual(t5[0].id, t5[1].id);
        for (const grp of Object.values(C.ORDEAL_GROUPS)) assert.ok(!(grp.includes(t5[0].id) && grp.includes(t5[1].id)));
        assert.ok(!(t5.some(o => o.id === 'familyLikeness') && t5.some(o => o.id === 'seenIsSpent')));
      }
      // The sealed lines name what it may be, never which.
      const lines = C.ordealLines(t5);
      assert.ok(lines.every(l => /^Ordeal: sealed/.test(l)), JSON.stringify(lines));
    }
  }
  assert.ok(seconds > 300, `seconds dealt: ${seconds}`);
  // The pairs that name the Brand's rank: never on your 3s or your traps beside a walled master.
  assert.ok(!Run.ordealPairOk('outOfPlace', 'brand', 'curator', [3, 1]));
  assert.ok(!Run.ordealPairOk('brand', 'glutton', 'lodger', ['mine', 6]) || C.ORDEAL_GROUPS.rankBend.includes('glutton'));
  assert.ok(!Run.ordealPairOk('wearyFeet', 'brand', 'curator', [5, 'mine']));
  assert.ok(Run.ordealPairOk('wearyFeet', 'brand', 'curator', [5, 2]));
  assert.ok(Run.ordealPairOk('wearyFeet', 'brand', 'watchman', [3, 'mine']), 'the Watchman is not walled');
});

test('the art: the two plaques and the two markers are drawn, each in its palette', () => {
  global.self = global;
  require('../js/art-icons.js');
  for (const k of ['o_drowningVault', 'o_turncoats', 'mk_ripple', 'mk_turned']) {
    const sp = global.FD.SpriteData[k];
    assert.ok(sp && sp.rows.length === sp.h && sp.rows.every(r => r.length === sp.w), k);
    for (const r of sp.rows) for (const ch of r) assert.ok(ch === '.' || sp.pal[ch], `${k}: ${ch}`);
  }
  for (const id of Object.keys(C.ORDEALS)) assert.ok(global.FD.SpriteData[C.ORDEALS[id].icon], id + ' has its plaque');
});
