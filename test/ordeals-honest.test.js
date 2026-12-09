'use strict';
/* The ordeals' honesty harness (docs/ORDEALS.md 4.7, the pattern of pass 5's never-misleading fights): for each built
 * ordeal, fights over all three layouts of its floor with the Grand Army (Forward!), the Burglars (masks, Sleight),
 * the Asylum (Unreadable) and a party holding the Informer’s Letters and the Thimblerigger’s Cups. The horrors play their own AI on
 * their own view; your side plays the frozen reference AI and takes any action its view offers at random. After every
 * move, for both observers:
 *   1. every fact a gate taught (s.ruled) excludes nothing true, every fact and zone is true, and every hidden piece's
 *      true kind keeps weight in the other side's pencil marks while no face stands on its side (a face is a bluff);
 *   2. a view holds nothing outside its whitelist, never the bag of a draw, and only its own side's ruled facts;
 *   3. for every attack the side to move could make, the outcome on its view equals the engine's wherever the view
 *      knows both kinds and the defender's abilities (or asks of the true kind of a defender with none): the rank hook
 *      agrees;
 *   4. the side's legal moves on its own view equal the engine's (the gate agrees, giving way included);
 *   5. no fight ends 'stuck' while the stuck side had a move the gates held back;
 *   6. every ruled fact has its reason on the card (s.ruledWhy);
 *   7. a save and reload mid-fight plays on to the same state;
 *   8. every give-way says so in the log, to both sides.
 * The markers that tell a hidden piece's kind (the Frost's rime) are drawn from your own pieces only (js/ui.js
 * frostMark reads INFO of your own token), which no view of the horrors' is given. */
const test = require('node:test');
const assert = require('node:assert/strict');
const Engine = require('../js/engine.js');
const Deduce = require('../js/deduce.js');
const AI = require('../js/ai.js');
const C = require('../js/content.js');
const Run = require('../js/run.js');
const K = require('./ai-kit.js');

const ORDS = { frost: { floor: 3, boss: 'vigil' }, lookingGlass: { floor: 3, boss: 'follower' }, pinning: { floor: 6, boss: 'mare' }, turningGlass: { floor: 6, boss: 'sleeper' } };
// Stages 2 and 3 (docs/ORDEALS.md 4.9): each over four fights, one for each expedition, the floor's layouts in turn.
const MORE = { outOfPlace: 'curator', wearyFeet: 'curator', oldHabits: 'watchman', brand: 'watchman', firstStitch: 'restorer', skinForSkin: 'restorer', glutton: 'lodger', movingDay: 'lodger',
  wetPowder: 'vigil', noRetreat: 'follower', closeQuarters: 'mourner', pretender: 'mourner', heavyCoat: 'unpicker', undertow: 'unpicker', ebb: 'climber', lesserHand: 'mothmother',
  candles: 'mothmother', familyLikeness: 'sleeper', seenIsSpent: 'sleeper', rider: 'mare',
  // Stage 4: the board and the bench.
  drowningVault: 'mare', turncoats: 'climber' };
for (const [id, boss] of Object.entries(MORE)) ORDS[id] = { floor: C.BOSSES[boss].act, boss, few: true };
const PARTIES = [{ start: 'grandarmy' }, { start: 'burglars' }, { start: 'asylum' }, { start: 'dig', relics: ['counterintelligence', 'shell_game'] }];

function ordealFight(id, party, layout, seed) {
  const O = ORDS[id];
  const run = Run.newRun({ seed, start: party.start });
  run.act = O.floor; run.newFloor = false; run.bosses[O.floor] = O.boss;
  run.ordeals[O.floor] = { id, second: null, boss: O.boss };
  for (const r of party.relics || []) Run.giveRelic(run, r);
  for (const t of ['seer', 'runner', 'martyr', 'captain', 'sapper', 'assassin']) Run.addUnit(run, t);
  run.pos = run.map.rows[2][0].id; Run.enterNode(run, run.map.rows[3][0].id);
  run.fight.board = layout;
  if (party.crowded) run.fight.lineup = ['runner', 'captain', 'major', 'mine'].map(type => run.army.find(u => u.type === type).uid);
  Run.lockLineup(run);
  const g = run.fight.game;
  // Old Habits: half your pieces stand where their ranks stood "last fight" (s.oldSetup, in no view).
  if (id === 'oldHabits') g.oldSetup = g.pieces.filter((p, i) => p.owner === 'player' && i % 2 === 0).map(p => ({ r: p.r, c: p.c, k: Engine.INFO[p.type].mover ? 'r' + Engine.INFO[p.type].rank : p.type }));
  // The Burglars wear their faces (masks: as many as their count allows).
  const rng = Engine.makeRng(seed * 31 + 7);
  for (const p of g.pieces.filter(q => q.owner === 'player' && q.type !== 'banner')) {
    const faces = Engine.TYPES.filter(t => t !== p.type && Engine.canMask(g, p, t));
    if (faces.length && rng() < 0.4) Engine.setMask(g, p.id, faces[Math.floor(rng() * faces.length)]);
  }
  Run.beginFight(run);
  if (party.crowded) {
    // Box in the unfrozen runner. The other ranks have raw moves, so the first turn must give way.
    const positions = { runner: [7, 7], mine: [6, 7], banner: [7, 6], captain: [6, 0], major: [6, 2] };
    for (const p of g.pieces.filter(p => p.owner === 'player')) [p.r, p.c] = positions[p.type];
    g.memo.player.frost = { now: [6, 4], next: [4, 2] };
    assert.ok(Engine.gatesLapse(g, 'player'));
  }
  return { run, g, rng };
}

function check(g, label) {
  const bad = m => assert.fail(`${label}: ${m}`);
  for (const obs of ['player', 'enemy']) {
    const opp = Engine.opponent(obs);
    // 1. Every ruled fact, fact and zone is true; every hidden piece's kind keeps weight.
    for (const id in g.ruled[obs]) { const p = Engine.byId(g, id); if (p.alive && g.ruled[obs][id].includes(p.type)) bad(`${obs} rules out the true ${p.type} of ${id} (${JSON.stringify(g.ruledWhy[obs][id])})`); }
    for (const id in g.facts[obs]) { const p = Engine.byId(g, id); if (p.alive && g.facts[obs][id].includes(p.type)) bad(`${obs}'s fact on ${id} is false`); }
    for (const z of g.zones[obs]) { const n = z.ids.filter(id => { const p = Engine.byId(g, id); return p.alive && p.type === z.type; }).length; if (z.atLeast ? n < z.n : n !== z.n) bad(`${obs}'s zone is false`); }
    // A face worn is a bluff, and is meant to mislead: the weights are checked while none stands on that side.
    const v = Engine.viewFor(g, obs), d = Deduce.ofView(v);
    const faces = g.pieces.some(p => p.owner === opp && p.alive && p.mask);
    if (!faces) for (const p of g.pieces) if (p.owner === opp && p.alive && !p.revealed && !(d.pieces[p.id] && d.pieces[p.id].probs[p.type] > 0)) bad(`${obs} gives ${p.id} (${p.type}) no weight (relaxed ${d.dropped})`);
    // 2. The whitelist; the bag of a draw in no view; one's own ruled facts only.
    for (const k of Object.keys(v)) if (!Engine.VIEW_TOP.includes(k)) bad(`view key ${k}`);
    if ('ordealBag' in v || 'ruleRng' in v || 'rngState' in v || 'oldSetup' in v || 'turned' in v) bad('a secret in a view');
    assert.deepEqual(v.ruled, JSON.parse(JSON.stringify(g.ruled[obs] || {})));
    // 6. Every ruled fact has its reason.
    for (const id in g.ruled[obs]) { const why = (g.ruledWhy[obs][id] || []).reduce((a, w) => a.concat(w.out), []); for (const t of g.ruled[obs][id]) if (!why.includes(t)) bad(`${obs}'s ruled ${t} on ${id} has no reason`); }
  }
  if (g.phase !== 'battle') return;
  const side = g.turn, v = Engine.viewFor(g, side);
  // 4. The gate on the view.
  const eng = Engine.legalMoves(g, side), mine = Engine.legalMoves(v, side);
  assert.deepEqual(mine, eng, `${label}: ${side}'s moves on its view`);
  // 3. The fights.
  for (const m of eng) {
    if (!m.attack) continue;
    const a = Engine.byId(g, m.pieceId), q = Engine.byId(g, m.attack);
    const av = v.pieces.find(x => x.id === a.id), qv = v.pieces.find(x => x.id === q.id);
    const truth = Engine.outcome(a.type, q.type, Engine.fightOpts(g, a, q));
    const known = qv.revealed && qv.type === q.type && JSON.stringify(qv.quirks || []) === JSON.stringify(q.quirks || []) && Engine.orderOf(v, q.owner) === Engine.orderOf(g, q.owner);
    // (The defender's own secrets stay secret: its abilities until a fight shows them, the Grand Army's order of the day
    // until it shows. The rank hook reads neither.)
    const asked = !qv.revealed && !(q.quirks && q.quirks.length) && q.barbs == null && Engine.orderOf(v, q.owner) === Engine.orderOf(g, q.owner);
    if (known) assert.equal(Engine.outcome(a.type, q.type, Engine.fightOpts(v, av, qv)), truth, `${label}: ${a.type} on ${q.type}`);
    else if (asked) assert.equal(Engine.outcome(a.type, q.type, Engine.fightOpts(v, av, qv, { defType: q.type })), truth, `${label}: ${a.type} on a hidden ${q.type}`);
  }
}

function play(id, party, layout, seed, plies) {
  const { run, g, rng } = ordealFight(id, party, layout, seed);
  const label = `${id} ${party.start} ${layout} #${seed}`;
  const rp = Engine.makeRng(seed * 7919 + 1), re = Engine.makeRng(seed * 104729 + 3);
  let lapses = 0, ruled = 0, saves = 0, actions = 0;
  check(g, label);
  for (let i = 0; i < plies && g.phase === 'battle'; i++) {
    const side = g.turn;
    // A free action the side's view offers, now and then (Forward!, Sleight, a trade, the Thimblerigger’s Cups, Steel...).
    if ((!party.crowded || i > 0) && rng() < 0.3) {
      const v = Engine.viewFor(g, side);
      const ids = Object.keys(Engine.ACTIONS).filter(k => Engine.ACTIONS[k].kind === 'free' && Engine.canAction(g, side, k));
      if (ids.length) {
        const k = ids[Math.floor(rng() * ids.length)], ts = Engine.ACTIONS[k].targets(v, side);
        if (ts.length && Engine.useAction(g, side, k, ts[Math.floor(rng() * ts.length)])) { actions++; check(g, label + ' after ' + k); if (g.phase !== 'battle' || g.turn !== side) continue; }
      }
    }
    // 7. A save and reload mid-fight: the copy plays on to the same state. (From the second ply: a Floor V fight can end
    // in three turns.)
    const copy = i % 17 === 1 ? JSON.parse(JSON.stringify(g)) : null;
    const v = Engine.viewFor(g, side);
    const m = side === 'player' ? K.REF.chooseMove(v, { rng: rp }) : AI.chooseMove(v, { rng: re });
    if (!m) break;
    const before = Engine.legalMoves(g, side).length;
    const raw = g.pieces.filter(p => p.owner === side && p.alive).reduce((n, p) => n + Engine.rawMoves(g, p).length, 0);
    const ev = Engine.applyMove(g, m);
    if (copy) { Engine.applyMove(copy, m); assert.deepEqual(JSON.parse(JSON.stringify(copy)), JSON.parse(JSON.stringify(g)), `${label}: a reload plays on the same`); saves++; }
    // 8. A give-way says so, to both sides.
    if (ev.lapsed) {
      lapses++;
      for (const obs of ['player', 'enemy']) assert.ok(Engine.firedFor(ev, obs).some(e => e.data && e.data.kind === 'lapse'), `${label}: the give-way is told to ${obs}`);
    }
    assert.ok(before > 0 && raw > 0);
    check(g, label);
  }
  // 5. Never stuck because of an ordeal.
  if (g.reason === 'stuck') {
    const loser = Engine.opponent(g.winner);
    assert.equal(g.pieces.filter(p => p.owner === loser && p.alive).reduce((n, p) => n + Engine.rawMoves(g, p).length, 0), 0, `${label}: stuck with a move the gates held back`);
  }
  for (const obs of ['player', 'enemy']) ruled += Object.keys(g.ruled[obs]).length;
  return { lapses, ruled, saves, actions, turns: g.turnCount };
}

for (const id of Object.keys(ORDS)) {
  test(`ordeal honesty: ${C.ORDEALS[id].name}: never-misleading fights over its floor's three layouts, four expeditions`, () => {
    const layouts = C.ACTS[ORDS[id].floor - 1].boards;
    assert.equal(layouts.length, 3);
    let tot = { lapses: 0, ruled: 0, saves: 0, actions: 0, fights: 0 };
    PARTIES.forEach((party, pi) => layouts.forEach((layout, li) => {
      if (ORDS[id].few && li !== pi % 3) return;
      // The Drowning Vault plays long enough for the sea to come in twice (turns 20 and 40).
      const r = play(id, party, layout, 100 + pi * 10 + li, id === 'drowningVault' ? 100 : ORDS[id].few ? 60 : 70);
      for (const k of ['lapses', 'ruled', 'saves', 'actions']) tot[k] += r[k];
      tot.fights++;
    }));
    if (process.env.ORDEAL_TELL) console.log(id, JSON.stringify(tot));
    assert.equal(tot.fights, ORDS[id].few ? 4 : 12);
    assert.ok(tot.saves >= tot.fights, 'reloads were checked');
    assert.ok(tot.actions > 0, 'actions were taken');
    // The gates taught the horrors something, all of it true (checked after every move).
    if (id === 'frost' || id === 'pinning') assert.ok(tot.ruled > 0, `${id}: the moves taught the horrors (${tot.ruled})`);
  });
}

test('ordeal honesty: the give-way in a real fight (the Pinning, a crowded back row) writes only true facts and never ends a fight stuck', () => {
  const r = play('pinning', { start: 'grandarmy', crowded: true }, C.ACTS[5].boards[0], 501, 20);
  assert.ok(r.lapses >= 1, 'a give-way was played through');
});
