'use strict';
/* Roguelike pass 2, the intelligence relics (docs/ROGUELIKE.md 5: The Last Telegram, the Gamekeeper’s Tripwire, Captured Orders),
 * the Rules in force card, and fact reasons and badges. Each rule learns a comparison on the killed hook: partial
 * information that never names a piece, with a public count of uses. */
const test = require('node:test');
const assert = require('node:assert/strict');
const Engine = require('../js/engine.js');
const Deduce = require('../js/deduce.js');
const AI = require('../js/ai.js');
const C = require('../js/content.js');
const Run = require('../js/run.js');
const Players = require('../tools/playbot/players.js');
const { INFO, TYPES } = Engine;

const ARMY16 = { warlord: 1, captain: 1, colonel: 1, major: 2, sapper: 2, runner: 3, seer: 1, assassin: 1, martyr: 1, mine: 2, banner: 1 };
const INTEL = { transmission: true, tripwire: true, capturedOrders: true };

/* A hand-set 8×8 fight (lakes at c3/c4 and f3/f4 rows 3-4). Each side gets a far-off runner pair so no clash ends it. */
function hand(player, enemy, mods) {
  const s = Engine.createGame('battle');
  s.pieces = [];
  const mk = (id, owner, [type, r, c]) => ({ id, owner, type, r, c, alive: true, revealed: false, seen: null, mask: null, moved: false, movedFar: false,
    far: 0, steps: 0, lastFrom: null, quirks: [], moveOnce: 0, kills: 0, unit: null });
  player.forEach((x, i) => s.pieces.push(mk('p' + i, 'player', x)));
  enemy.forEach((x, i) => s.pieces.push(mk('e' + i, 'enemy', x)));
  s.armies = { player: ARMY16, enemy: ARMY16 };
  Object.assign(s.mods.player, (mods && mods.player) || {});
  Object.assign(s.mods.enemy, (mods && mods.enemy) || {});
  s.phase = 'battle'; s.turn = 'player';
  Engine.fillUses(s);
  return s;
}
const fired = (ev, rule) => ev.fired.filter(e => e.rule === rule);
const kinds = s => TYPES.filter(t => !s.includes(t));   // what is left after an exclusion

/* ---------- The Last Telegram ---------- */
test('The Last Telegram: a 2 destroyed by a horror tells, for each hidden horror beside the killer, whether it outranks it', () => {
  // The Sitter (4) at d5 takes the runner; a Hive (5) and a Hound (3) stand hidden beside d5 after it moves there.
  const s = hand([['runner', 5, 3], ['banner', 7, 7], ['major', 7, 0]],
    [['major', 4, 3], ['colonel', 5, 2], ['sapper', 5, 4], ['banner', 0, 0], ['runner', 0, 7]], { player: { transmission: true } });
  assert.equal(s.uses.player.transmission, undefined, 'no count of uses (no caps)');
  assert.equal(Engine.usesLeft(s, 'player', 'transmission'), Infinity);
  s.turn = 'enemy';
  const ev = Engine.applyMove(s, { pieceId: 'e0', r: 5, c: 3 });
  const f = fired(ev, 'transmission');
  assert.equal(f.length, 1);
  assert.deepEqual(f[0].ids, ['e0', 'e1', 'e2']);
  assert.equal(f[0].data.n, 2); assert.equal(f[0].data.hi, 1); assert.equal(f[0].data.at, 5);
  assert.equal(f[0].seen, 'all');
  // The Hive outranks the Sitter: everything rank 4 and below (and traps, the Volume) is struck off.
  assert.deepEqual(kinds(s.facts.player.e1).sort(), ['captain', 'colonel', 'warlord']);
  assert.deepEqual(kinds(s.facts.player.e2).sort(), ['assassin', 'banner', 'major', 'martyr', 'mine', 'runner', 'sapper', 'seer']);
  assert.deepEqual(s.factWhy.player.e1[0].cmp, { at: 5, high: true, ref: 'major' });
  assert.equal(C.firedText(f[0], 'player', s), 'The Last Telegram: one of the two horrors beside the Sitter (4) outranks it.');
  assert.match(C.firedText(f[0], 'enemy', s), /^The Last Telegram: they learn which of the 2 beside your/);
  assert.equal(C.factLine('enemy', s.factWhy.player.e1[0]), 'The Last Telegram: outranks the Sitter (4).');
  assert.equal(C.factLine('enemy', s.factWhy.player.e2[0]), 'The Last Telegram: does not outrank the Sitter (4).');
  assert.equal(C.factBadge(s.factWhy.player.e1), '≥5');
  assert.equal(C.factBadge(s.factWhy.player.e2), '≤4');
  // Nothing is learned of the killer itself: the fight showed it.
  assert.equal(s.facts.player.e0, undefined);
});

test('The Last Telegram: also when the 2 attacks and loses; never for a trap, a draw-back, the 7 or a lone killer; and every time, with no count', () => {
  const mods = { player: { transmission: true } };
  // Attacking and losing: the killer is the defender, on its own square.
  let s = hand([['runner', 6, 3], ['banner', 7, 7], ['major', 7, 0]], [['major', 5, 3], ['sapper', 4, 3], ['banner', 0, 0], ['runner', 0, 7]], mods);
  let ev = Engine.applyMove(s, { pieceId: 'p0', r: 5, c: 3 });
  assert.equal(fired(ev, 'transmission').length, 1);
  assert.ok(s.facts.player.e1.includes('warlord'), 'the Hound does not outrank the Sitter');
  // A trap's kill tells nothing, and spends nothing.
  s = hand([['runner', 6, 3], ['banner', 7, 7], ['major', 7, 0]], [['mine', 5, 3], ['sapper', 4, 3], ['banner', 0, 0], ['runner', 0, 7]], mods);
  ev = Engine.applyMove(s, { pieceId: 'p0', r: 5, c: 3 });
  assert.equal(fired(ev, 'transmission').length, 0);
  // A seer that draws back has not fallen.
  s = hand([['seer', 6, 3], ['banner', 7, 7], ['major', 7, 0]], [['major', 5, 3], ['sapper', 4, 3], ['banner', 0, 0], ['runner', 0, 7]], mods);
  for (const p of s.pieces) p.withdraws = Engine.withdrawsOf(s, p), p.withdrawFrom = [];
  ev = Engine.applyMove(s, { pieceId: 'p0', r: 5, c: 3 });
  assert.equal(ev.attack.result, 'withdrew'); assert.equal(fired(ev, 'transmission').length, 0);
  // The 7 has nothing above it: no line tells anything there.
  s = hand([['runner', 6, 3], ['banner', 7, 7], ['major', 7, 0]], [['warlord', 5, 3], ['sapper', 4, 3], ['banner', 0, 0], ['runner', 0, 7]], mods);
  ev = Engine.applyMove(s, { pieceId: 'p0', r: 5, c: 3 });
  assert.equal(fired(ev, 'transmission').length, 0);
  // A killer with nothing hidden beside it: nothing to tell, nothing spent.
  s = hand([['runner', 6, 3], ['banner', 7, 7], ['major', 7, 0]], [['major', 5, 3], ['banner', 0, 0], ['runner', 0, 7]], mods);
  ev = Engine.applyMove(s, { pieceId: 'p0', r: 5, c: 3 });
  assert.equal(fired(ev, 'transmission').length, 0);
  // No count (no caps, 1 December 2026): three runners walk into the same Curator, each with a Hound hidden beside it.
  s = hand([['runner', 6, 3], ['runner', 6, 2], ['runner', 6, 4], ['banner', 7, 7], ['major', 7, 0]],
    [['captain', 5, 3], ['sapper', 4, 3], ['banner', 0, 0], ['runner', 0, 7]], mods);
  const hit = id => { s.turn = 'player'; return fired(Engine.applyMove(s, { pieceId: id, r: 5, c: 3 }), 'transmission').length; };
  const step = id => { s.turn = 'player'; Engine.applyMove(s, { pieceId: id, r: 6, c: 3 }); };
  assert.equal(hit('p0'), 1);
  step('p1'); assert.equal(hit('p1'), 1);
  step('p2'); assert.equal(hit('p2'), 1, 'a third transmission: there is no count');
});

test('The Last Telegram: against a 6 the line is drawn at the 6 itself (above it is only the 7, which would name a piece)', () => {
  const s = hand([['runner', 6, 3], ['banner', 7, 7], ['major', 7, 0]], [['captain', 5, 3], ['warlord', 4, 3], ['colonel', 5, 2], ['banner', 0, 0], ['runner', 0, 7]], { player: { transmission: true } });
  const ev = Engine.applyMove(s, { pieceId: 'p0', r: 5, c: 3 });
  const f = fired(ev, 'transmission')[0];
  assert.equal(f.data.at, 6);
  assert.deepEqual(kinds(s.facts.player.e1).sort(), ['captain', 'warlord'], 'the 7 is rank 6 or higher: two kinds left, not one');
  assert.equal(C.factLine('enemy', s.factWhy.player.e1[0]), 'The Last Telegram: rank 6 or higher.');
  assert.match(C.firedText(f, 'player', s), /one of the two horrors beside the Curator \(6\) is rank 6 or higher\.$/);
  for (const ln of [5, 4, 3, 2, 1, 0]) assert.ok(Engine.lineAbove(ln) != null);
  assert.equal(Engine.lineAbove(7), null);
  for (let k = 0; k <= 6; k++) {
    const at = Engine.lineAbove(k);
    const hi = TYPES.filter(t => INFO[t].mover && INFO[t].rank >= at), lo = TYPES.filter(t => !hi.includes(t));
    assert.ok(hi.length >= 2 && lo.length >= 2, 'no answer names one kind: rank ' + k);
  }
});

test('The Last Telegram mirrored: held by the horrors, it teaches them about your pieces in the same way', () => {
  const s = hand([['major', 5, 3], ['colonel', 5, 2], ['sapper', 5, 4], ['banner', 7, 7], ['runner', 7, 0]],
    [['runner', 4, 3], ['banner', 0, 0], ['major', 0, 7]], { enemy: { transmission: true } });
  s.turn = 'enemy';
  const ev = Engine.applyMove(s, { pieceId: 'e0', r: 5, c: 3 });
  const f = fired(ev, 'transmission')[0];
  assert.ok(f && f.side === 'enemy');
  assert.deepEqual(kinds(s.facts.enemy.p1).sort(), ['captain', 'colonel', 'warlord']);
  assert.ok(s.facts.enemy.p2.includes('colonel'));
  assert.equal(s.facts.player.p1, undefined);
  assert.equal(C.firedText(f, 'enemy', s), `The Last Telegram: one of the two pieces beside the ${C.short('player', 'major')} (4) outranks it.`);
  assert.match(C.firedText(f, 'player', s), /they learn which of the 2 beside your/);
  // No count to show: the rule fires every time its moment comes, for the horrors as for you.
  assert.equal(Engine.usesLeft(Engine.viewFor(s, 'player'), 'enemy', 'transmission'), Infinity);
});

/* ---------- The Gamekeeper’s Tripwire ---------- */
test('The Gamekeeper’s Tripwire: a trap that destroys an attacker tells which hidden horrors beside the attacker’s square are rank 4 or higher', () => {
  // The Sitter attacks the trap at d6 from d5; beside d5: a Hive (5) at c5 and a Lamp-Moth (2) at e5, and the trap.
  const s = hand([['mine', 6, 3], ['banner', 7, 7], ['major', 7, 0]],
    [['major', 5, 3], ['colonel', 5, 2], ['runner', 5, 4], ['sapper', 4, 3], ['banner', 0, 0], ['runner', 0, 7]], { player: { tripwire: true } });
  assert.equal(s.uses.player.tripwire, undefined, 'no count of uses (no caps)');
  s.turn = 'enemy';
  const ev = Engine.applyMove(s, { pieceId: 'e0', r: 6, c: 3 });
  assert.equal(ev.attack.result, 'defender');
  const f = fired(ev, 'tripwire')[0];
  assert.ok(f, 'fired');
  assert.deepEqual(f.ids, ['e0', 'e1', 'e2', 'e3']);
  assert.equal(f.data.n, 3); assert.equal(f.data.hi, 1); assert.equal(f.data.at, 4);
  assert.deepEqual(kinds(s.facts.player.e1).sort(), ['captain', 'colonel', 'major', 'warlord']);
  assert.deepEqual(kinds(s.facts.player.e2).sort(), ['assassin', 'banner', 'martyr', 'mine', 'runner', 'sapper', 'seer']);
  assert.equal(C.factLine('enemy', s.factWhy.player.e1[0]), 'The Gamekeeper’s Tripwire: rank 4 or higher.');
  assert.equal(C.factLine('enemy', s.factWhy.player.e2[0]), 'The Gamekeeper’s Tripwire: rank 3 or lower, or a piece that never moves.');
  assert.equal(C.factBadge(s.factWhy.player.e1), '≥4');
  assert.equal(C.factBadge(s.factWhy.player.e3), '≤3');
  assert.equal(C.firedText(f, 'player', s), 'The Gamekeeper’s Tripwire: one of the three horrors beside the fallen Sitter is rank 4 or higher.');
});

test('The Gamekeeper’s Tripwire: not when a 3 clears the trap, not for a trap that is not yours; and every time, with no count', () => {
  const mods = { player: { tripwire: true } };
  let s = hand([['mine', 6, 3], ['banner', 7, 7], ['major', 7, 0]], [['sapper', 5, 3], ['colonel', 5, 2], ['banner', 0, 0], ['runner', 0, 7]], mods);
  s.turn = 'enemy';
  let ev = Engine.applyMove(s, { pieceId: 'e0', r: 6, c: 3 });
  assert.equal(ev.attack.result, 'attacker'); assert.equal(fired(ev, 'tripwire').length, 0);
  // Your piece walking into their trap does not set off your wire.
  s = hand([['major', 5, 3], ['banner', 7, 7], ['runner', 7, 0]], [['mine', 4, 3], ['colonel', 4, 2], ['banner', 0, 0], ['runner', 0, 7]], mods);
  ev = Engine.applyMove(s, { pieceId: 'p0', r: 4, c: 3 });
  assert.equal(fired(ev, 'tripwire').length, 0);
  // Four wires in a fight: there is no count (no caps, 1 December 2026).
  s = hand([['mine', 6, 3], ['mine', 6, 4], ['banner', 7, 7], ['major', 7, 0]],
    [['major', 5, 3], ['major', 5, 4], ['runner', 4, 4], ['colonel', 5, 2], ['runner', 4, 3], ['banner', 0, 0], ['runner', 0, 7], ['assassin', 5, 5]], mods);
  const go = (id, r, c) => { s.turn = 'enemy'; return Engine.applyMove(s, { pieceId: id, r, c }); };
  assert.equal(fired(go('e0', 6, 3), 'tripwire').length, 1);
  assert.equal(fired(go('e1', 6, 4), 'tripwire').length, 1);
  go('e2', 5, 4);                                                  // a Lamp-Moth steps down, then walks in
  assert.equal(fired(go('e2', 6, 4), 'tripwire').length, 1);
  go('e4', 5, 3);
  assert.equal(fired(go('e4', 6, 3), 'tripwire').length, 1, 'a fourth wire');
});

/* ---------- Captured Orders ---------- */
test('Captured Orders: a won attack tells, for each hidden horror beside the fallen one, whether it outranks it', () => {
  const s = hand([['major', 5, 3], ['banner', 7, 7], ['runner', 7, 0]],
    [['sapper', 4, 3], ['colonel', 3, 3], ['runner', 4, 4], ['banner', 0, 0], ['runner', 0, 7]], { player: { capturedOrders: true } });
  const ev = Engine.applyMove(s, { pieceId: 'p0', r: 4, c: 3 });
  assert.equal(ev.attack.result, 'attacker');
  const f = fired(ev, 'capturedOrders')[0];
  assert.ok(f);
  assert.deepEqual(f.ids, ['e0', 'e1', 'e2']);
  assert.equal(f.data.at, 4); assert.equal(f.data.hi, 1);
  assert.deepEqual(kinds(s.facts.player.e1).sort(), ['captain', 'colonel', 'major', 'warlord']);
  assert.deepEqual(kinds(s.facts.player.e2).sort(), ['assassin', 'banner', 'martyr', 'mine', 'runner', 'sapper', 'seer']);
  assert.equal(C.factLine('enemy', s.factWhy.player.e1[0]), 'Captured Orders: outranks the Hound (3).');
  assert.equal(C.firedText(f, 'player', s), 'Captured Orders: one of the two horrors beside the fallen Hound (3) outranks it.');
});

test('Captured Orders: not for a tie, a martyr taking its killer, a cleared trap or a defence; and every time, with no count', () => {
  const mods = { player: { capturedOrders: true } };
  const once = (mine, theirs, mover, to, turn) => {
    const s = hand(mine, theirs, mods);
    s.turn = turn || 'player';
    const ev = Engine.applyMove(s, { pieceId: mover, r: to[0], c: to[1] });
    return { s, ev, n: fired(ev, 'capturedOrders').length };
  };
  const B = [['banner', 7, 7], ['runner', 7, 0]], EB = [['banner', 0, 0], ['runner', 0, 7]];
  assert.equal(once([['major', 5, 3], ...B], [['major', 4, 3], ['colonel', 3, 3], ...EB], 'p0', [4, 3]).n, 0, 'a tie');
  assert.equal(once([['major', 5, 3], ...B], [['martyr', 4, 3], ['colonel', 3, 3], ...EB], 'p0', [4, 3]).n, 0, 'the Drowned takes its killer');
  assert.equal(once([['sapper', 5, 3], ...B], [['mine', 4, 3], ['colonel', 3, 3], ...EB], 'p0', [4, 3]).n, 0, 'a trap has no rank');
  const d = once([['major', 5, 3], ...B], [['sapper', 4, 3], ['colonel', 3, 3], ...EB], 'e0', [5, 3], 'enemy');
  assert.equal(d.ev.attack.result, 'defender'); assert.equal(d.n, 0, 'winning a defence is not an attack');
  // A third won attack still reads the line: no count.
  const s = hand([['captain', 5, 3], ['banner', 7, 7], ['runner', 7, 0]],
    [['sapper', 4, 3], ['runner', 3, 3], ['major', 2, 3], ['colonel', 2, 2], ['colonel', 3, 2], ['banner', 0, 0], ['runner', 0, 7]], mods);
  const go = (r, c) => { s.turn = 'player'; return fired(Engine.applyMove(s, { pieceId: 'p0', r, c }), 'capturedOrders').length; };
  assert.equal(go(4, 3), 1); assert.equal(go(3, 3), 1); assert.equal(go(2, 3), 1);
  assert.equal(s.uses.player.capturedOrders, undefined);
});

test('the three in one exchange: a 2 that trades with a 2 beside crowds fires Transmission, and a trap and a won attack the others', () => {
  // A tie between 2s: the runner falls to a horror of rank 2 (Transmission fires); Captured Orders does not (a tie).
  const s = hand([['runner', 5, 3], ['banner', 7, 7], ['major', 7, 0]],
    [['seer', 4, 3], ['major', 3, 3], ['assassin', 4, 2], ['banner', 0, 0], ['runner', 0, 7]], { player: INTEL });
  for (const p of s.pieces) { p.withdraws = 0; p.withdrawFrom = []; }
  const ev = Engine.applyMove(s, { pieceId: 'p0', r: 4, c: 3 });
  assert.equal(ev.attack.result, 'both');
  const f = fired(ev, 'transmission')[0];
  assert.ok(f); assert.equal(f.data.at, 3); assert.equal(f.data.hi, 1);
  assert.equal(fired(ev, 'capturedOrders').length, 0);
  assert.ok(s.facts.player.e1.includes('runner') && !s.facts.player.e1.includes('major'));
});

/* ---------- Texts ---------- */
test('every comparison sentence exists for both observers, for every party, and fits the report (100 characters)', () => {
  const g = Engine.createGame('battle');
  for (const party of Object.keys(C.STARTS)) {
    C.setParty(party);
    for (const rule of ['transmission', 'tripwire', 'capturedOrders']) {
      for (const ref of TYPES.filter(t => INFO[t].mover)) {
        const at = rule === 'tripwire' ? 4 : Engine.lineAbove(INFO[ref].rank);
        if (at == null) continue;
        for (let n = 1; n <= 4; n++) for (let hi = 0; hi <= n; hi++) for (const side of ['player', 'enemy']) {
          const e = { rule, side, ids: [], seen: 'all', data: { kind: 'compare', at, n, hi, ref, rank: INFO[ref].rank } };
          for (const o of ['player', 'enemy']) {
            const t = C.firedText(e, o, g);
            assert.ok(t && t.length <= 100, `${party} ${rule}: "${t}" (${t.length})`);
            assert.ok(!/undefined|NaN|null/.test(t), t);
          }
        }
      }
    }
    for (const id of ['transmission', 'tripwire', 'capturedOrders']) {
      assert.ok(C.RULE_TIPS[id] && C.RULE_NAMES[id] && C.RULE_ICON[id], id);
      assert.equal(C.firedKind({ rule: id, data: {} }), 'fact');
    }
  }
  C.setParty('grandarmy');
});

test('the relic records: rule, icon, tags, works and against, How to play line, and the bot values them', () => {
  const ids = { transmission: 'transmission', tripwire: 'tripwire', captured_orders: 'capturedOrders' };
  const art = require('fs').readFileSync(require('path').join(__dirname, '../js/art-wrenhaven.js'), 'utf8');
  for (const [id, rule] of Object.entries(ids)) {
    const r = C.RELICS[id];
    assert.ok(r, id);
    assert.equal(r.mods[rule], 1);   // a count since stacking (docs/STACKING.md 3.2)
    assert.ok(Engine.RULES[rule], rule);
    assert.ok(/^r_/.test(r.icon) && art.includes(`"${r.icon}"`), 'icon ported: ' + r.icon);
    assert.ok(r.tags.includes('intel'));
    assert.ok(r.works && r.against && r.howto);
    assert.ok(Players.relicWorth(id) >= 4);
    assert.equal(C.ruleIcon(rule, 'player', [id]), r.icon);
  }
  assert.equal(C.relicKind(C.RELICS.captured_orders), 'Uncommon relic');
});

test('the relic pool keeps a relic back for its floor or its expedition', () => {
  const run = Run.newRun({ seed: 9, start: 'grandarmy' });
  // Uncommon, since pass 4: an elite's relics are uncommon or better (docs/ROGUELIKE.md 6).
  C.RELICS.__test_late = { name: 'Late', icon: 'r_page', rarity: 'uncommon', price: 1, text: 'x', floorMin: 3 };
  C.RELICS.__test_dig = { name: 'Dig only', icon: 'r_page', rarity: 'uncommon', price: 1, text: 'x', party: 'dig' };
  try {
    const pool = () => { const seen = new Set(); for (let i = 0; i < 400; i++) { const r = Run.newRun({ seed: i, start: run.startId }); r.act = run.act; for (const o of Run.victorySpoils(r, 'elite')) if (o.kind === 'relic') seen.add(o.id); } return seen; };
    run.act = 1;
    let seen = pool();
    assert.ok(!seen.has('__test_late') && !seen.has('__test_dig'));
    run.act = 3;
    seen = pool();
    assert.ok(seen.has('__test_late') && !seen.has('__test_dig'));
    run.startId = 'dig'; run.act = 1;
    seen = pool();
    assert.ok(seen.has('__test_dig') && !seen.has('__test_late'));
  } finally { delete C.RELICS.__test_late; delete C.RELICS.__test_dig; }
});

test('a run holding the relics carries their rules into its fights, with no count of uses', () => {
  const run = Run.newRun({ seed: 21, start: 'grandarmy' });
  for (const id of ['transmission', 'tripwire', 'captured_orders']) Run.giveRelic(run, id);
  const id = Run.availableNodes(run).find(x => /fight|elite/.test(Run.nodeById(run, x).kind)) || Run.availableNodes(run)[0];
  Run.enterNode(run, id); Run.lockLineup(run);
  if (!run.fight) return;   // the first row held no fight on this seed
  Run.beginFight(run);
  const g = run.fight.game;
  assert.equal(g.mods.player.transmission, 1);   // one copy held (stacking)
  assert.deepEqual([g.uses.player.transmission, g.uses.player.tripwire, g.uses.player.capturedOrders], [undefined, undefined, undefined]);
  assert.equal(Engine.usesLeft(Engine.viewFor(g, 'enemy'), 'player', 'tripwire'), Infinity, 'held, with no count');
  const R = C.rulesInForce({ g, startId: run.startId, relics: run.relics, act: run.act });
  const names = R.yours.map(x => x.name);
  for (const n of ['Formation', 'Veterans', 'The Last Telegram', 'The Gamekeeper’s Tripwire', 'Captured Orders']) assert.ok(names.includes(n), n);
  assert.doesNotMatch(R.yours.find(x => x.name === 'The Gamekeeper’s Tripwire').text, /left\)|a fight/);
  assert.ok(R.theirs.some(x => x.name === 'The floor'));
});

test('Rules in force lists a master’s twists and doctrine, and the comparison rules a master may carry', () => {
  const boss = Object.values(C.BOSSES).find(b => b.twists && b.twists.length) || Object.values(C.BOSSES)[0];
  const g = Engine.createGame('battle');
  g.mods.enemy = Object.assign({}, g.mods.enemy, { tripwire: true, transmission: true, capturedOrders: true });
  const R = C.rulesInForce({ g, startId: 'grandarmy', relics: [], boss, act: boss.act });
  const txt = R.theirs.map(x => x.text).join(' ');
  for (const n of ['The Last Telegram:', 'The Gamekeeper’s Tripwire:', 'Captured Orders:']) assert.ok(txt.includes(n), n);
  assert.ok(R.theirs.every(x => x.name));
});

/* ---------- Never misleading ---------- */
/* A random 8×8 fight with the three rules on both sides, the player's pieces carrying abilities and disguises
 * (the horrors carry none, as in the game). */
function intelFight(seed) {
  const rng = Engine.makeRng(seed);
  const pm = Object.assign({ masks: rng() < 0.5 ? 2 : 0, sleight: rng() < 0.3 ? 1 : 0, formation: rng() < 0.3 }, INTEL);
  const em = Object.assign({ tiesWin: rng() < 0.15, anyWithdraw: rng() < 0.2 ? 1 : 0 }, INTEL);
  const s = Engine.createGame(Object.assign({}, Engine.BOARDS.f3a || Engine.BOARDS.f4a, { armies: { player: ARMY16, enemy: ARMY16 }, mods: { player: pm, enemy: em }, seed: (rng() * 4e9) >>> 0 }));
  for (const side of ['enemy', 'player']) Engine.placeArmy(s, side, AI.chooseSetup(s, side, rng));
  for (const p of s.pieces.filter(q => q.owner === 'player')) {
    if (rng() < 0.3) p.quirks.push(['steady', 'wary', 'grudge', 'rally', 'quick', 'shade'][Math.floor(rng() * 6)]);
    if (pm.masks && rng() < 0.25) { const faces = TYPES.filter(t => s.armies.player[t] && t !== p.type && t !== 'banner'); Engine.setMask(s, p.id, faces[Math.floor(rng() * faces.length)]); }
  }
  Engine.startBattle(s);
  return { s, rng };
}
/* Every fact any observer holds is true of the piece it is about. */
function factsTrue(s) {
  for (const obs of ['player', 'enemy']) for (const id in s.facts[obs]) {
    const p = Engine.byId(s, id);
    if (s.facts[obs][id].includes(p.type)) return `${obs} rules out the true ${p.type} of ${id} (${JSON.stringify(s.factWhy[obs][id])})`;
  }
  return null;
}
function playIntel(seed, check) {
  const { s, rng } = intelFight(seed);
  let n = 0, bad = null, plies = 0;
  while (s.phase === 'battle' && plies++ < 300 && !bad) {
    const side = s.turn;
    if (Engine.canAction(s, side, 'sleight') && rng() < 0.1) {
      const ts = Engine.ACTIONS.sleight.targets(Engine.viewFor(s, side), side);
      Engine.useAction(s, side, 'sleight', ts[Math.floor(rng() * ts.length)]);
    }
    const moves = Engine.legalMoves(s, side);
    if (!moves.length) break;
    const att = moves.filter(m => m.attack), pool = att.length && rng() < 0.6 ? att : moves;
    const m = plies % 8 === 0 ? AI.chooseMove(Engine.viewFor(s, side), { rng }) : pool[Math.floor(rng() * pool.length)];
    const ev = Engine.applyMove(s, m);
    n += ev.fired.filter(e => INTEL[e.rule]).length;
    bad = check(s);
  }
  return { n, bad };
}

test('never misleading: over 300 seeded fights the comparisons never rule out a piece’s true type, for either observer', () => {
  let n = 0;
  for (let g = 0; g < 300; g++) {
    const r = playIntel(4242 + g, s => {
      const f = factsTrue(s);
      if (f) return f;
      // The player's pencil marks (the horrors wear no disguises): every hidden horror's true type keeps weight,
      // and the facts never force a relaxation.
      const v = Engine.viewFor(s, 'player');
      const d = Deduce.deduce(v.pieces.filter(p => p.owner === 'enemy'), v.armies.enemy, v.facts, { zones: v.zones });
      if (d.relaxed) return 'the player’s marks relaxed';
      for (const p of s.pieces) if (p.owner === 'enemy' && p.alive && !p.revealed && !(d.pieces[p.id] && d.pieces[p.id].probs[p.type] > 0)) return `${p.id} (${p.type}) given no weight`;
      return null;
    });
    assert.equal(r.bad, null, `fight ${g}: ${r.bad}`);
    n += r.n;
  }
  assert.ok(n > 300, 'only ' + n + ' firings');
});

test('never misleading: the check catches a lie (each comparison answered on the wrong side of its line)', () => {
  let caught = 0;
  for (let g = 0; g < 40; g++) {
    const { s, rng } = intelFight(4242 + g);
    let bad = null, plies = 0;
    while (s.phase === 'battle' && plies++ < 300 && !bad) {
      const moves = Engine.legalMoves(s, s.turn);
      if (!moves.length) break;
      const att = moves.filter(m => m.attack), pool = att.length && rng() < 0.6 ? att : moves;
      const ev = Engine.applyMove(s, pool[Math.floor(rng() * pool.length)]);
      // Flip what this move's comparisons wrote: each listed piece is told the other side of its line.
      for (const e of ev.fired.filter(x => INTEL[x.rule])) for (const id of e.ids.slice(1)) {
        const w = s.factWhy[e.side][id];
        if (w) s.facts[e.side][id] = TYPES.filter(t => !w[w.length - 1].out.includes(t));
      }
      bad = factsTrue(s);
    }
    if (bad) caught++;
  }
  assert.ok(caught > 10, 'the check caught only ' + caught);
});

test('the shipped rules with the three comparisons never chain too deep, never throw (100 fights)', () => {
  for (let g = 0; g < 100; g++) {
    const { s, rng } = intelFight(9100 + g);
    let plies = 0;
    while (s.phase === 'battle' && plies++ < 400) {
      const m = plies % 4 === 0 ? AI.chooseMove(Engine.viewFor(s, s.turn), { rng }) : (() => {
        const ms = Engine.legalMoves(s, s.turn), att = ms.filter(x => x.attack), pool = att.length && rng() < 0.5 ? att : ms;
        return pool[Math.floor(rng() * pool.length)];
      })();
      if (!m) break;
      const ev = Engine.applyMove(s, m);
      assert.ok(!ev.fired.some(e => e.data.tooDeep));
    }
    if (s.phase === 'over') assert.ok(s.winner);
  }
});

/* ---------- The bot ---------- */
test('the bot values what a rule taught: a position with more comparisons on hidden horrors scores higher', () => {
  const s = hand([['runner', 5, 3], ['banner', 7, 7], ['major', 7, 0]], [['major', 4, 3], ['colonel', 4, 2], ['banner', 0, 0], ['runner', 0, 7]], { player: INTEL });
  const before = Players.evaluate(s, {});
  Engine.learn(s, 'player', 'e1', ['runner', 'seer'], { rule: 'transmission', cmp: { at: 5, high: true, ref: 'major' } });
  assert.ok(Players.evaluate(s, {}) > before);
});

test('a forced-hold fight with the three relics plays out with the smart bot (no illegal move, firings recorded)', () => {
  const Sim = require('../tools/playbot/sim.js');
  for (let i = 0; i < 2; i++) {
    const t = Sim.playFloorFight(300 + i, 3, 'smart', { samples: 1, depth: 2, width: 3, relics: ['transmission', 'tripwire', 'captured_orders'] });
    assert.ok(typeof t.won === 'boolean');
    for (const id of ['transmission', 'tripwire', 'capturedOrders']) assert.ok(t.held.includes(id + '|player'), id + ' held');
  }
});
