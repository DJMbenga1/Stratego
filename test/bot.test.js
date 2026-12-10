'use strict';
/* Roguelike pass 2, the bot stage (docs/ROGUELIKE.md 9): the playtest bot (tools/playbot) values the nine relics by
 * their tags and by what its army feeds them, weighs Prodding Rod's prods and Forward! (the Hobnailed Boots) in its search,
 * sets its trap forward and baits it for the Gamekeeper’s Tripwire (and the run keeps that trap fielded), looks at the hammer-and-anvil step for the Netmender’s Pincers, keeps officers paired for
 * Take Up the Sword, and records every illegal choice (none is expected). */
const test = require('node:test');
const assert = require('node:assert/strict');
const Engine = require('../js/engine.js');
const C = require('../js/content.js');
const Run = require('../js/run.js');
const AI = require('../js/ai.js');
const Players = require('../tools/playbot/players.js');
const Sim = require('../tools/playbot/sim.js');
const { INFO } = Engine;

// The Last Telegram (transmission) merged into Captured Orders in the relic audit's part 5b: eight are left of the nine.
const NINE = ['tripwire', 'captured_orders', 'prodding_rod', 'soft_shoes', 'pincer', 'forced_march', 'conscription', 'vengeance'];

/* A hand-set fight, as in tools.test.js: each side's army is exactly what stands. */
function hand(player, enemy, mods) {
  const s = Engine.createGame('battle');
  s.pieces = [];
  const mk = (id, owner, [type, r, c]) => ({ id, owner, type, r, c, alive: true, revealed: false, seen: null, mask: null, moved: false, movedFar: false,
    far: 0, steps: 0, lastFrom: null, quirks: [], moveOnce: 0, kills: 0, unit: null, withdraws: 0, withdrawFrom: [] });
  player.forEach((x, i) => s.pieces.push(mk('p' + i, 'player', x)));
  enemy.forEach((x, i) => s.pieces.push(mk('e' + i, 'enemy', x)));
  const count = side => { const a = {}; for (const p of s.pieces) if (p.owner === side) a[p.type] = (a[p.type] || 0) + 1; return a; };
  s.armies = { player: count('player'), enemy: count('enemy') };
  Object.assign(s.mods.player, (mods && mods.player) || {});
  Object.assign(s.mods.enemy, (mods && mods.enemy) || {});
  s.phase = 'battle'; s.turn = 'player';
  Engine.fillUses(s);
  return s;
}

/* ---------- Worth by tags ---------- */
// Changed in roguelike pass 4's bot stage: the tag scorer counts a relic's best tag in full and a quarter of each
// other, and a run's worth reads the card's Works with and Works against lines too (test/rewardbot.test.js).
test('every tagged relic is worth what its tags promise, with no hand value', () => {
  // Take Up the Sword (vengeance) is a tactic since phase 4: worth its tags as a tactic.
  assert.ok(C.TACTICS.vengeance.tags.length && Players.tacticWorth('vengeance') === Players.tagWorth('vengeance'));
  for (const id of NINE.filter(id => C.RELICS[id])) {
    assert.ok(C.RELICS[id].tags && C.RELICS[id].tags.length, id + ' has tags');
    assert.equal(Players.RELIC_WORTH[id], Players.tagWorth(id), id);
    assert.ok(Players.relicWorth(id) >= 4 && Players.relicWorth(id) <= 8, id + ' ' + Players.relicWorth(id));
  }
  // An uncommon one is worth more than the same tags on a common one.
  assert.ok(Players.tagWorth('vengeance') > 3 + 2 + 0.25 * 1.5 - 1e-9);
});

test('a relic is worth less to an army that cannot feed its rule, and more beside relics that share its tags', () => {
  const run = Run.newRun({ seed: 3, start: 'dig' });
  const rod = Players.relicWorth('prodding_rod', run);
  const noSappers = Object.assign({}, run, { army: run.army.filter(u => u.type !== 'sapper') });
  // No 3 to prod with: 3 less, though the Dig's expedition is on its Works with line (half a point).
  assert.equal(Players.relicWorth('prodding_rod', noSappers), Players.RELIC_WORTH.prodding_rod - 3 + 0.5, 'no 3 to prod with');
  assert.ok(rod > Players.relicWorth('prodding_rod', noSappers));
  // Captured Orders shares "intel" with the Gamekeeper’s Tripwire (half a point) and names the Silver Dagger on its
  // Works with line (half a point): a point more.
  const co = Players.relicWorth('captured_orders', run);
  const plus = add => Players.relicWorth('captured_orders', Object.assign({}, run, { relics: run.relics.concat(add) }));
  assert.equal(plus(['tripwire']), co + 0.5, 'a shared tag');
  assert.equal(plus(['silver_dagger']), co + 0.5, 'a link');
  assert.equal(plus(['tripwire', 'silver_dagger']), co + 1);
  // A doctrine's own tags add nothing: Take Up the Sword (tempo, elite) beside Soft Shoes (deceive, tempo) adds half a point
  // to the Dig, none to the Grand Army, whose Forward! is already tempo.
  const ga = Run.newRun({ seed: 3, start: 'grandarmy' });
  const shoes = r => Players.relicWorth('soft_shoes', r);
  // (A tactic's tags count as a relic's do.)
  assert.equal(shoes(Object.assign({}, run, { relics: [], tactics: ['vengeance'] })), shoes(Object.assign({}, run, { relics: [], tactics: [] })) + 0.5);
  assert.equal(shoes(Object.assign({}, ga, { relics: [], tactics: ['vengeance'] })), shoes(Object.assign({}, ga, { relics: [], tactics: [] })));
  // The affinity is capped (and so are the links).
  const many = Object.assign({}, run, { relics: ['silver_dagger', 'captured_orders', 'tripwire', 'prodding_rod', 'scout_report', 'vengeance'] });
  assert.ok(Players.relicWorth('captured_orders', many) - Players.relicWorth('captured_orders', Object.assign({}, run, { relics: [] })) <= 3);
});

test('the smart bot takes the relic its army can use', () => {
  const run = Run.newRun({ seed: 4, start: 'grandarmy' });
  run.army = run.army.filter(u => u.type !== 'sapper');
  run.pending = { options: [{ kind: 'relic', id: 'prodding_rod' }, { kind: 'relic', id: 'conscription' }] };
  const bot = Players.makePlayer('smart', {});
  assert.equal(bot.choices.reward(run), 1, 'The Draft Wheel, not a rod with no 3 to hold it');
  run.army.push({ uid: 'x1', type: 'sapper', quirks: [] }, { uid: 'x2', type: 'sapper', quirks: [] });
  run.army = run.army.filter(u => ['assassin', 'martyr', 'runner', 'seer'].indexOf(u.type) < 0);
  assert.equal(bot.choices.reward(run), 0, 'the rod, with 3s and no 1s or 2s to raise');
});

/* ---------- The Gamekeeper’s Tripwire: the trap fielded, forward and baited ---------- */
// Pass 3 generalised pass 2's Tripwire-only rule: whenever the default lineup fills a place, it keeps one trap, with
// the Gamekeeper’s Tripwire or without. The bot's bait still brings the face it wears in from the bench, now in the lineup step.
test('the run fields its trap on a full board, and with the Gamekeeper’s Tripwire the bot sets it forward wearing a cheap face', () => {
  const setup = relics => {
    const run = Run.newRun({ seed: 11, start: 'grandarmy' });
    run.act = 3; run.newFloor = false;
    for (const r of relics) Run.giveRelic(run, r);
    for (const t of ['seer', 'runner', 'martyr', 'captain', 'colonel', 'runner', 'sapper']) Run.addUnit(run, t);
    run.map.rows[0][0].kind = 'fight';
    Run.enterNode(run, run.map.rows[0][0].id);
    return run;
  };
  // Without the Gamekeeper’s Tripwire the default lineup keeps the trap too; the bot leaves it as it is, with no face. (These keep the
  // run's default lineup, field: 'default', to test the bait alone; the bot's own fielding is test/fielding.test.js.)
  const plain = setup([]);
  Players.makePlayer('smart', { mask: 'none', field: 'default' }).lineup(plain);
  Run.lockLineup(plain);
  const pt = plain.fight.game.pieces.find(p => p.owner === 'player' && p.type === 'mine');
  assert.ok(pt, 'the trap takes the field on Floor III');
  assert.ok(!plain.fight.bench.some(uid => plain.army.find(u => u.uid === uid).type === 'mine'));
  Players.makePlayer('smart', { mask: 'none' }).deploy(plain, Engine.makeRng(1));
  assert.equal(pt.mask, null);

  const run = setup(['tripwire']);
  Players.makePlayer('smart', { mask: 'none', field: 'default' }).lineup(run);
  Run.lockLineup(run);
  const g = run.fight.game;
  assert.ok(g.pieces.find(p => p.owner === 'player' && p.type === 'mine'), 'The Gamekeeper’s Tripwire held: the trap is fielded');
  assert.equal(Engine.armySize(g.armies.player), g.pieces.filter(p => p.owner === 'player').length, 'the army list matches the board');
  assert.equal(Engine.armySize(g.armies.player), C.CAP + 1, 'thirteen and the Volume');
  const used = Players.makePlayer('smart', { mask: 'none' }).deploy(run, Engine.makeRng(1));
  const trap = g.pieces.find(p => p.owner === 'player' && p.type === 'mine');
  assert.equal(trap.r, Engine.zoneRows(g, 'player')[0], 'in the front row');
  assert.equal(trap.mask, 'assassin', 'wearing the face of a 1');
  assert.equal(used, 1);
  // The fight starts and the face holds.
  Run.beginFight(run);
  const v = Engine.viewFor(g, 'enemy').pieces.find(p => p.id === trap.id);
  assert.equal(v.type, 'assassin');

  // On Floor IV the kept trap takes the 1's place in the lineup; the bot brings the 1 back for a runner in the lineup
  // step, so the face can be worn.
  const deep = Run.newRun({ seed: 11, start: 'grandarmy' });
  deep.act = 4; deep.newFloor = false;
  Run.giveRelic(deep, 'tripwire');
  for (const t of ['seer', 'runner', 'martyr', 'captain', 'sapper']) Run.addUnit(deep, t);
  deep.lineup = deep.army.filter(u => u.type !== 'assassin').map(u => u.uid);
  deep.map.rows[0][0].kind = 'fight';
  Run.enterNode(deep, deep.map.rows[0][0].id);
  const kinds = () => deep.fight.lineup.map(uid => deep.army.find(u => u.uid === uid).type);
  assert.ok(kinds().indexOf('assassin') < 0 && kinds().filter(t => t === 'mine').length === 1);
  const runners = kinds().filter(t => t === 'runner').length;
  Players.makePlayer('smart', { mask: 'none', field: 'default' }).lineup(deep);
  assert.equal(kinds().filter(t => t === 'assassin').length, 1);
  assert.equal(kinds().filter(t => t === 'runner').length, runners - 1);
  Run.lockLineup(deep);
  const h = deep.fight.game;
  Players.makePlayer('smart', { mask: 'none' }).deploy(deep, Engine.makeRng(1));
  assert.equal(h.pieces.find(p => p.owner === 'player' && p.type === 'mine').mask, 'assassin');
});

/* ---------- Prodding Rod in the search ---------- */
test('a prod is a candidate of the search: played out on the same worlds, and chosen when the trap is likely enough', () => {
  // A hidden 3 beside an unmoved horror that is a trap one time in three: under the bar the horrors' rule sets for a
  // hidden prodder, so only the search can choose it.
  const s = hand([['sapper', 5, 3], ['banner', 7, 7], ['major', 7, 1]], [['mine', 4, 3], ['banner', 0, 0], ['runner', 0, 7], ['colonel', 0, 3]], { player: { prod: true } });
  // The Volume is known, so no attack on the unmoved horror can be a capture.
  Engine.reveal(s, Engine.byId(s, 'e1'), 'fight');
  const view = Engine.viewFor(s, 'player');
  assert.equal(AI.chooseAction(view), null, 'the horrors\' rule waits for a likelier trap');
  // minHidden lowers that bar: a trap one time in three, beside a hidden 3.
  const t = hand([['sapper', 5, 3], ['banner', 7, 7], ['runner', 7, 0]], [['mine', 4, 3], ['banner', 0, 0], ['colonel', 0, 3]], { player: { prod: true } });
  assert.equal(AI.chooseAction(Engine.viewFor(t, 'player')), null);
  assert.deepEqual(AI.chooseAction(Engine.viewFor(t, 'player'), { minHidden: 0.3 }), { id: 'prod', target: { by: 'p0', at: 'e0' } });
  const cfg = { samples: 4, depth: 1, width: 3 };
  const core = Players.searchCore(s, Object.assign({}, cfg, { always: true }), Engine.makeRng(2), []);
  assert.ok(core.worlds.length && core.belief);
  const big = Players.prodCall(s, Object.assign({}, cfg, { prodInfo: 20 }), core, core.belief);
  assert.deepEqual(big, { action: { id: 'prod', target: { by: 'p0', at: 'e0' } } });
  assert.equal(Players.prodCall(s, Object.assign({}, cfg, { prodInfo: 20, minTrap: 0.5 }), core, core.belief), null, 'no target is likely enough');
  assert.equal(Players.prodCall(s, Object.assign({}, cfg, { prod: false }), core, core.belief), null);
  // The search left the real fight as it was.
  assert.equal(s.turn, 'player');
  assert.ok(!Engine.byId(s, 'e0').revealed && !Engine.byId(s, 'p0').revealed && !s.facts.player.e0);
  // The bot's act returns it, and it is legal.
  const a = Players.makePlayer('smart', Object.assign({ prodInfo: 20, minHidden: 0.9 }, cfg)).act({ fight: { game: s } }, Engine.makeRng(3), []);
  assert.equal(a.action.id, 'prod');
  assert.ok(Engine.useAction(s, 'player', 'prod', a.action.target));
});

/* ---------- The Netmender’s Pincers and Take Up the Sword in the search's eyes ---------- */
test('the search looks at the step that closes a hammer and anvil round a horror', () => {
  // A known horror runner (2) on row 3; your runner (2) below it can be the hammer, and your seer's step to the
  // square above it makes the anvil.
  const s = hand([['runner', 4, 3], ['seer', 2, 2], ['banner', 7, 7]], [['runner', 3, 3], ['banner', 0, 0], ['major', 0, 7]], { player: { pincer: true } });
  Engine.reveal(s, Engine.byId(s, 'e0'), 'fight');
  const view = Engine.viewFor(s, 'player');
  const scored = AI.scoreMoves(view, { noise: false });
  const out = Players.pincerApproach(view, Players.playerBelief(s), scored);
  assert.ok(out.some(x => x.m.pieceId === 'p1' && x.m.r === 2 && x.m.c === 3), JSON.stringify(out.map(x => x.m)));
  // Without the Netmender’s Pincers, nothing.
  const t = hand([['runner', 4, 3], ['seer', 2, 2], ['banner', 7, 7]], [['runner', 3, 3], ['banner', 0, 0], ['major', 0, 7]]);
  assert.deepEqual(Players.pincerApproach(Engine.viewFor(t, 'player'), Players.playerBelief(t), AI.scoreMoves(Engine.viewFor(t, 'player'), { noise: false })), []);
  // The anvil is worth something in the position score once closed.
  const u = hand([['runner', 4, 3], ['seer', 2, 3], ['banner', 7, 7]], [['runner', 3, 3], ['banner', 0, 0], ['major', 0, 7]], { player: { pincer: true } });
  const w = hand([['runner', 4, 3], ['seer', 2, 3], ['banner', 7, 7]], [['runner', 3, 3], ['banner', 0, 0], ['major', 0, 7]]);
  assert.ok(Players.evaluate(u, {}) > Players.evaluate(w, {}));
});

test('with Take Up the Sword an officer with a mover beside it is worth a little more', () => {
  const pair = mods => hand([['colonel', 6, 3], ['runner', 6, 4], ['banner', 7, 7]], [['runner', 1, 1], ['banner', 0, 0]], mods);
  const apart = mods => hand([['colonel', 6, 3], ['runner', 6, 6], ['banner', 7, 7]], [['runner', 1, 1], ['banner', 0, 0]], mods);
  const V = { player: { vengeance: true } };
  const gain = Players.evaluate(pair(V), {}) - Players.evaluate(apart(V), {});
  const base = Players.evaluate(pair(), {}) - Players.evaluate(apart(), {});
  assert.ok(Math.abs(gain - base - 0.15) < 1e-9, `${gain} ${base}`);
});

/* ---------- Forced-hold fights ---------- */
test('a forced-hold fight with all eight relics: every rule held, no illegal choice, telemetry recorded', () => {
  for (let i = 0; i < 2; i++) {
    const t = Sim.playFloorFight(800 + i, 3, 'smart', { samples: 1, depth: 2, width: 3, relics: NINE });
    assert.ok(typeof t.won === 'boolean');
    for (const id of ['tripwire', 'capturedOrders', 'prod', 'softShoes', 'pincer', 'forcedMarch', 'conscription', 'vengeance']) {
      assert.ok(t.held.includes(id + '|player'), id + ' held');
    }
    assert.equal(t.illegal, 0, 'no illegal move or action');
    if (t.turns >= 15) assert.ok(t.cands15 > 0 && t.cands15 <= Object.keys(INFO).length, String(t.cands15));
  }
});

test('the combat rules: the bot plays two actions a turn, ends a turn (End turn, or Decline) only when no move is worth more than standing still, with nothing illegal and within its bound; the classic rules never see it', () => {
  const skips = { classic: 0, combat: 0 }, moves = { classic: 0, combat: 0 }, turns = { classic: 0, combat: 0 };
  for (const [label, combat] of [['classic', {}], ['combat', null]]) {
    // Three fights each, and up to seven more under the combat rules while none has ended a turn early (the horrors'
    // setup moves which fights do: 8 Dec 2026, the Volume's shield; with Exploitation no base rule, 9 Dec 2026, no
    // Decline comes of a won attack, and the first early end is the ninth fight's).
    for (let seed = 1; seed <= 10 && (seed <= 3 || (label === 'combat' && skips.combat === 0)); seed++) {
      const t = Sim.playFloorFight(seed, 1, 'basic', Object.assign({ search: 0 }, combat ? { combat } : {}));
      assert.equal(t.illegal, 0, label + ': no illegal move or action');
      assert.equal(t.timeout, false, label + ': the fight ends within the bound');
      // Under the classic rules a Decline is only ever of an optional extra action (a starting tactic's, since 10 Dec
      // 2026: docs/ENGINE_REWORK.md section 11), never the turn's own: End turn alone is counted there.
      skips[label] += ((t.actions && t.actions.endTurn) || 0) + (label === 'combat' ? ((t.actions && t.actions.decline) || 0) : 0);
      moves[label] += t.attacks.length; turns[label] += t.turns;
    }
  }
  assert.equal(skips.classic, 0, 'no End turn or Decline under the classic rules');
  assert.ok(skips.combat > 0, 'the bot ends some turns early under the combat rules');
  // Its bar, on the positions of fights under the combat rules: End turn is chosen exactly when no move scores above 0
  // on the one-ply scores (a Decline, open first, takes its place), unless the pressure's count of quiet rounds has
  // reached its warning.
  const REFAI = require('../tools/playbot/ref-ai.js');
  let asked = 0, ended = 0;
  for (let seed = 1; seed <= 4 && !ended; seed++) {
    const run = Run.newRun({ seed, start: 'grandarmy' });
    run.act = 3; run.newFloor = false;
    Run.setupFight(run, { id: run.map.rows[0][0].id, kind: 'fight' });
    Run.lockLineup(run); Run.beginFight(run);
    run.aiSearchScale = 0;
    const g = run.fight.game, rng = Engine.makeRng(seed), player = Players.makePlayer('basic', { search: 0 });
    for (let ply = 0; ply < 400 && g.phase === 'battle'; ply++) {
      if (g.turn !== 'player') { Run.enemyMove(run); continue; }
      const view = Engine.viewFor(g, 'player');
      const open = Engine.ACTIONS.endTurn.canUse(view, 'player') && !Engine.ACTIONS.decline.canUse(view, 'player');
      const a = player.act(run, rng, []);
      if (open) {
        asked++;
        const best = Math.max(-Infinity, ...REFAI.scoreMoves(view, { noise: false }).map(x => x.s));
        const pr = view.memo.enemy && view.memo.enemy.pressure, still = !!(pr && pr.quiet >= Engine.PRESSURE.warn);
        assert.equal(!!(a.action && a.action.id === 'endTurn'), !(best > 0) && !still, 'End turn exactly when no move scores above standing still');
      }
      if (a.action) { if (a.action.id === 'endTurn') ended++; assert.ok(Run.useAction(run, a.action.id, a.action.target)); }
      else Run.playerMove(run, a.move);
    }
  }
  assert.ok(asked > 0 && ended > 0, `${asked} second actions weighed, ${ended} ended`);
});

test('analyze: the player’s Forward! is called DEAD only where the bot weighed it (the smart bot’s search), never for a bot that never tries it', () => {
  const { ruleFires } = require('../tools/playbot/analyze.js');
  const lines = F => { const out = [], log = console.log; console.log = (...a) => out.push(a.join(' ')); try { ruleFires(F); } finally { console.log = log; } return out.join('\n'); };
  const fight = weighs => ({ fired: {}, held: ['forward|player'], weighs });
  const basic = lines([fight([]), fight([])]);
  assert.match(basic, /forward\|player: 0\/2 \(0%\)  \(an action: the bots use none\)/);
  assert.doesNotMatch(basic, /DEAD/);
  assert.match(lines([fight(['forward']), fight(['forward'])]), /forward\|player: 0\/2 \(0%\)  DEAD/);
  // The telemetry records what the bot weighs: the smart bot's search weighs Forward! and Steel (the Nerve stage),
  // the basic bot nothing.
  assert.deepEqual(Sim.playFloorFight(31, 1, 'basic', { start: 'grandarmy' }).weighs, []);
  assert.deepEqual(Sim.playFloorFight(31, 1, 'smart', { start: 'grandarmy', samples: 1, depth: 2, width: 3 }).weighs, ['forward', 'steel']);
});

test('no roster cap: the smart bot never dismisses; with 30 pieces it takes a good offer, keeps everyone, and fields 13 or fewer quickly', () => {
  const smart = Players.makePlayer('smart').choices;
  const run = Run.newRun({ seed: 8, start: 'grandarmy' });
  run.newFloor = false;
  const promoted = Run.addUnit(run, 'seer');
  while (run.army.length < 30) Run.addUnit(run, 'runner');
  run.screen = 'reward';
  run.pending = { options: [{ kind: 'unit', type: 'captain', quirks: ['slayer'] }, { kind: 'promote', uid: promoted.uid }] };
  const log = { dismissals: [] };
  const i = smart.reward(run, () => 0.5, log);
  assert.equal(i, 0, 'the 6 is worth taking');
  assert.ok(Run.chooseReward(run, i));
  assert.equal(run.army.length, 31, 'nothing was sent home');
  run.screen = 'camp'; run.pending = { used: false };
  smart.camp(run, () => 0.5, log);
  assert.equal(log.dismissals.length, 0, 'the bot never dismisses');
  assert.equal(run.army.length, 31);
  assert.equal(typeof Players.botDismiss, 'undefined');
  // Fielding from 40: a lineup within the cap, in good time.
  while (run.army.length < 40) Run.addUnit(run, ['captain', 'colonel', 'major', 'sapper', 'mine'][run.army.length % 5]);
  run.screen = 'map'; run.pending = null; run.act = 3;
  run.map.rows[0][0].kind = 'fight'; Run.enterNode(run, run.map.rows[0][0].id);
  const t0 = Date.now();
  const lu = Players.fieldLineup(run, {});
  assert.ok(Date.now() - t0 < 3000, `fielding from 40 took ${Date.now() - t0} ms`);
  assert.ok(lu.length >= 1 && lu.length <= C.CAP);
  assert.ok(Run.lockLineup(run));
});

test('the signatures: the smart bot weighs each expedition’s own action on its search’s worlds, and none with signatures off', () => {
  // docs/EXPEDITION_AUDIT.md: the bots never used the Hymn, the Whistle, the Jemmy and the rest, so the measured gaps
  // compared doctrines alone (tools/playbot/players.js sigCall and sigTell).
  // A fight the horrors end early may leave the signature unspent, so a second seed may be asked (the horrors' Volume guard, 8 Dec 2026).
  for (const [start, id] of [['order', 'hymn'], ['kennel', 'whistle']]) {
    let seed = 41, t;
    for (; seed <= 43; seed++) {
      t = Sim.playFloorFight(seed, 2, 'smart', { start, samples: 2, depth: 3, width: 4 });
      assert.equal(t.illegal, 0);
      if ((t.actions || {})[id] > 0) break;
    }
    assert.ok((t.actions || {})[id] > 0, `${start}: ${JSON.stringify(t.actions)}`);
    const off = Sim.playFloorFight(seed, 2, 'smart', { start, samples: 2, depth: 3, width: 4, signatures: false });
    assert.ok(!(off.actions || {})[id], `${start} off: ${JSON.stringify(off.actions)}`);
  }
  assert.ok(Players.SIG_SEARCH.indexOf('hymn') >= 0 && Players.SIG_TELL.indexOf('jemmy') >= 0);
});
