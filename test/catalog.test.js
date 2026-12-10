'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const Engine = require('../js/engine');
const Run = require('../js/run');
const Content = require('../js/content');

function fight(player, enemy, mods = {}) {
  const game = Engine.createGame('battle');
  for (const [side, army] of Object.entries({ player, enemy })) {
    const counts = {};
    const pieces = army.map(([type, r, c, quirks = []], index) => {
      counts[type] = (counts[type] || 0) + 1;
      return { id: side[0] + index, owner: side, type, r, c, quirks, alive: true };
    });
    game.armies[side] = counts;
    if (side === 'player') game.pieces = [];
    game.pieces.push(...pieces);
  }
  Object.assign(game.mods.player, mods);
  game.phase = 'battle';
  game.turn = 'player';
  Engine.fillUses(game);
  return game;
}

test('catalog composition relics count only the locked lineup and double through Twin Glass', () => {
  const run = Run.newRun({ seed: 47, start: 'grandarmy' });
  run.act = 4;
  // The People’s Army and Officers’ Call became tactics (docs/ENGINE_REWORK.md 9.1): the Twin Glass doubles relics only.
  for (const id of ['peoples_army', 'officers_commission', 'black_company', 'twin_glass']) Run.giveRelic(run, id);
  assert.deepEqual(run.tactics.filter(id => id === 'peoples_army' || id === 'officers_commission'), ['peoples_army', 'officers_commission']);
  for (const type of ['runner', 'captain', 'assassin']) Run.addUnit(run, type);
  Run.setupFight(run, { id: 'catalog', kind: 'fight' });
  const originalHost = Run.hostFor(run);
  const preview = Run.previewGame(run).mods.player;
  assert.equal(preview.commissionOrders, run.army.filter(u => u.type === 'captain').length);
  assert.equal(preview.companyMasks, 2 * run.army.filter(u => u.type === 'assassin').length);
  assert.equal(preview.peoplesSteps, Math.floor(run.army.filter(u => Engine.INFO[u.type].rank && Engine.INFO[u.type].rank <= 2).length / 3));
  assert.ok(Run.benchRemove(run, run.army.find(u => u.type === 'assassin').uid));
  assert.equal(Run.previewGame(run).mods.player.companyMasks, preview.companyMasks - 2);
  assert.deepEqual(Run.hostFor(run), originalHost);
});

test('Reposition spends a charge, keeps the turn and offers only legal adjacent empty squares', () => {
  const game = fight([['runner', 6, 3], ['banner', 7, 7]], [['captain', 5, 3], ['banner', 0, 7]], { peoplesSteps: 2 });
  assert.equal(Engine.useAction(game, 'player', 'peoplesArmy', { by: 'p0', r: 5, c: 3 }), null);
  const move = Engine.ACTIONS.peoplesArmy.targets(Engine.viewFor(game, 'player'), 'player')[0];
  assert.ok(move);
  assert.ok(Engine.useAction(game, 'player', 'peoplesArmy', move));
  assert.equal(game.turn, 'player');
  assert.equal(game.uses.player.peoplesArmy, 1);
  assert.equal(Engine.byId(game, 'p0').c, move.c);
});

test('The Fourth’s Tankards agrees with the enemy view and ignores hidden or disguised support', () => {
  const game = fight([['major', 5, 3], ['major', 5, 2], ['major', 6, 3], ['banner', 7, 7]],
    [['colonel', 4, 3], ['banner', 0, 7]], { fourthRegiment: 2 });
  const p = Engine.byId(game, 'p0');
  assert.equal(Engine.rankOf(game, p, 'major'), 4);
  for (const id of ['p1', 'p2']) Engine.reveal(game, Engine.byId(game, id), 'fight');
  assert.equal(Engine.rankOf(game, p, 'major'), 6);
  const enemyView = Engine.viewFor(game, 'enemy');
  assert.equal(Engine.rankOf(enemyView, Engine.byId(enemyView, 'p0'), 'major'), 6);
});

test('A saved reserve can enter once without appearing in the opposing view before arrival', () => {
  const game = fight([['runner', 5, 3], ['sapper', 6, 6], ['banner', 7, 7]],
    [['captain', 4, 3], ['banner', 0, 7]], { secondLine: 1 });
  game.reserveRoster = [{ unit: 'bench-unique', type: 'runner', quirks: ['fleet'] }];
  const saved = JSON.parse(JSON.stringify(game));
  assert.ok(!JSON.stringify(Engine.viewFor(saved, 'enemy')).includes('bench-unique'));
  const event = Engine.applyMove(saved, { pieceId: 'p0', r: 4, c: 3 });
  assert.ok(event.fired.some(entry => entry.rule === 'reservePayoff'));
  const arrivals = saved.pieces.filter(piece => piece.unit === 'bench-unique');
  assert.equal(arrivals.length, 1);
  assert.equal(arrivals[0].r, Engine.backRow(saved, 'player'));
  assert.equal(saved.memo.player.reservePayoff.secondLine, 1);
});

test('Hollow Return records the fall and rises once while Executioner changes only combat', () => {
  const game = fight([['assassin', 5, 3, ['hollowReturn']], ['major', 5, 6, ['executioner']], ['banner', 7, 7]],
    [['captain', 4, 3], ['colonel', 4, 6], ['banner', 0, 7]]);
  const event = Engine.applyMove(game, { pieceId: 'p0', r: 4, c: 3 });
  assert.ok(event.fired.some(entry => entry.rule === 'hollowReturn'));
  assert.equal(game.falls.player.assassin, 1);
  assert.equal(Engine.byId(game, 'p0').alive, true);
  const att = Engine.byId(game, 'p1'), def = Engine.byId(game, 'e1');
  assert.equal(Engine.outcome(att.type, def.type, Engine.fightOpts(game, att, def)), 'defender');
  Engine.reveal(game, def, 'fight');
  assert.equal(Engine.outcome(att.type, def.type, Engine.fightOpts(game, att, def)), 'both');
  assert.equal(Engine.INFO[att.type].rank, 4);
});

test('Combat growth tracks wins in the fight and keeps the printed rank', () => {
  const game = fight([['major', 5, 3, ['blooded', 'battleRhythm']], ['banner', 7, 7]],
    [['runner', 4, 3], ['captain', 4, 6], ['banner', 0, 7]]);
  const event = Engine.applyMove(game, { pieceId: 'p0', r: 4, c: 3 });
  assert.equal(event.attack.result, 'attacker');
  const saved = JSON.parse(JSON.stringify(game));
  const att = Engine.byId(saved, 'p0'), def = Engine.byId(saved, 'e1');
  assert.equal(Engine.outcome(att.type, def.type, Engine.fightOpts(saved, att, def)), 'both');
  assert.equal(Engine.INFO[att.type].rank, 4);
});

test('Field Hospital provides a compatible survival ability', () => {
  const run = Run.newRun({ seed: 47, start: 'grandarmy' });
  const candidate = Run.recruitRoomOffers(run, 'hospital')[0];
  const theme = Content.RECRUIT_ROOMS.hospital;
  assert.ok(theme.roles.includes(candidate.type));
  assert.ok(candidate.quirks.some(id => theme.abilities.includes(id) && Content.QUIRKS[id].fits(candidate.type)));
  // Letters of Credit were retired with the silver trickles (docs/COMBOS.md section 5): a shop visit credits nothing.
  Run.giveRelic(run, 'twin_glass');
  Run.openShop(run);
  assert.equal(run.victoryCredit, undefined);
});

test('reserve priority is private, follows a save and skips active or absent pieces', () => {
  const run = Run.newRun({ seed: 24, start: 'grandarmy' });
  run.act = 4;
  Run.giveRelic(run, 'reserve_battalion');
  for (let i = 0; i < 12; i++) Run.addUnit(run, 'runner');
  Run.setupFight(run, { id: 'priority', kind: 'fight' });
  const pick = run.fight.bench.at(-1);
  assert.ok(pick);
  assert.equal(Run.setReserveLead(run, run.fight.lineup[0]), false);
  assert.equal(Run.setReserveLead(run, pick), true);
  const resumed = Run.sanitize(JSON.parse(JSON.stringify(run)));
  assert.equal(Run.previewGame(resumed).reserveRoster[0].unit, pick);
  assert.ok(!Object.hasOwn(Engine.viewFor(Run.previewGame(resumed), 'enemy'), 'reserveRoster'));
});

test('sacrifice and intelligence bonuses use previous combat events and preserve trap clearance', () => {
  const game = fight([['runner', 6, 3], ['major', 5, 3], ['banner', 7, 7]],
    [['captain', 4, 3], ['mine', 4, 6], ['banner', 0, 7]], { huntingLedger: 2, lastWill: 3 });
  const major = Engine.byId(game, 'p1'), captain = Engine.byId(game, 'e0');
  assert.equal(Engine.outcome('major', 'captain', Engine.fightOpts(game, major, captain)), 'defender');
  Engine.reveal(game, captain, 'fight');
  assert.equal(Engine.outcome('major', 'captain', Engine.fightOpts(game, major, captain)), 'both');
  const trap = Engine.byId(game, 'e1');
  Engine.reveal(game, trap, 'fight');
  assert.equal(Engine.outcome('major', 'mine', Engine.fightOpts(game, major, trap)), 'defender');
});

test('catalog army formations grant rank from positions and preserve the rank of the defender in reserve', () => {
  const game = fight([['major', 5, 3], ['runner', 6, 3], ['banner', 7, 7]],
    [['colonel', 4, 3], ['banner', 0, 7]], { spearhead: 2 });
  const att = Engine.byId(game, 'p0'), def = Engine.byId(game, 'e0');
  assert.equal(Engine.outcome(att.type, def.type, Engine.fightOpts(game, att, def)), 'attacker');
  Engine.byId(game, 'p1').c = 4;
  assert.equal(Engine.outcome(att.type, def.type, Engine.fightOpts(game, att, def)), 'defender');
});

test('Works fittings are purchasable for engines and build steam together on the board', () => {
  const run = Run.newRun({ seed: 3, start: 'works' });
  run.screen = 'camp';
  run.parts = 20;
  const engine = run.army.find(u => Engine.isEngine(Content.STARTS.works.mods, u.type, u.quirks));
  assert.ok(Run.fit(run, engine.uid, 'condenser'));
  assert.ok(Run.fit(run, engine.uid, 'transmission'));
  assert.ok(Run.fit(run, engine.uid, 'flywheel'));
  assert.ok(Run.fit(run, engine.uid, 'boilerAttachment'));
  assert.equal(run.parts, 2);

  const game = fight([['captain', 6, 1, ['boiler', 'condenser', 'steamTransmission']], ['major', 6, 2, ['boiler']],
    ['runner', 5, 6], ['banner', 7, 7]], [['captain', 4, 0], ['banner', 0, 7]], { steam: true });
  const donor = Engine.byId(game, 'p0'), recipient = Engine.byId(game, 'p1');
  donor.steam = 3;
  assert.ok(Engine.applyMove(game, { pieceId: 'p2', r: 5, c: 7 }));
  assert.equal(donor.steam, 3);
  assert.equal(recipient.steam, 2);
});

test('earned contract drafts survive reload and pay out after the ordinary reward', () => {
  const run = Run.newRun({ seed: 12, start: 'grandarmy' });
  run.act = 4;
  run.screen = 'reward';
  run.catalogOwed = { assassin: 1, specialist: 1 };
  // (The Engineers’ Union Token merged into the Engineer’s Kit in the relic audit's part 5b.)
  run.pending = { options: [], draft: true, spoils: [{ kind: 'relic', id: 'engineers_kit' }] };
  assert.ok(Run.chooseReward(run, null));
  assert.equal(run.pending.victorySpoils, true);
  assert.ok(Run.chooseReward(run, 0));
  assert.equal(run.pending.catalogTitle, 'The County Hangman’s Contract');
  assert.ok(run.pending.options.some(o => o.type === 'assassin'));
  const saved = Run.sanitize(JSON.parse(JSON.stringify(run)));
  assert.deepEqual(saved.pending.options, run.pending.options);
  assert.ok(Run.chooseReward(saved, null));
  assert.equal(saved.pending.catalogTitle, 'The Shipping Office Articles');
  assert.equal(saved.pending.options.length, 3);
  assert.equal(saved.catalogOwed.specialist, 0);
  assert.ok(Run.chooseReward(saved, null));
  assert.equal(saved.screen, 'map');
});

test('The Quarrymen’s Dynamite evolutions branch only in master spoils and keep the base effect', () => {
  const run = Run.newRun({ seed: 12, start: 'grandarmy' });
  run.act = 4;
  Run.giveRelic(run, 'silver_dagger');
  assert.ok(!Run.relicPool(run, 'rare').includes('red_fuse'));
  let cards;
  for (let i = 0; i < 30; i++) {
    run.pos = 'boss-' + i;
    cards = Run.victorySpoils(run, 'boss');
    if (cards.some(o => o.evolution)) break;
  }
  assert.deepEqual(cards[0].choices.map(c => c.id), ['red_fuse', 'black_powder']);
  run.screen = 'reward';
  run.pending = { mixedReward: true, options: cards };
  assert.equal(Run.sanitize(JSON.parse(JSON.stringify(run))).pending.options.length, 1);
  Run.giveRelic(run, 'red_fuse');
  const fx = Content.relicEffects(run.relics, run.startId);
  assert.equal(fx.mods.redFuse, 1);
  assert.equal(fx.mods.assassinKillsCaptain, 1);
  assert.ok(!Run.victorySpoils(run, 'boss').some(o => o.evolution));
});

test('A Leaf of Obadiah’s Grammar counts confirmed movers without requiring the hidden Volume or trap', () => {
  const game = fight([['major', 5, 3], ['banner', 7, 7]],
    [['colonel', 4, 3], ['runner', 4, 6], ['mine', 1, 5], ['banner', 0, 7]], { perfectReading: 2 });
  const a = Engine.byId(game, 'p0'), d = Engine.byId(game, 'e0');
  Engine.reveal(game, d, 'fight');
  assert.equal(Engine.outcome(a.type, d.type, Engine.fightOpts(game, a, d)), 'defender');
  Engine.reveal(game, Engine.byId(game, 'e1'), 'fight');
  assert.equal(Engine.outcome(a.type, d.type, Engine.fightOpts(game, a, d)), 'attacker');
});

test('The Pathfinder’s Tape preserves an already earned Lockstep move and its own unused charge', () => {
  const g = fight([['sapper', 5, 3, ['lockstep']], ['runner', 4, 4], ['banner', 7, 7]],
    [['mine', 4, 3], ['colonel', 3, 5], ['banner', 0, 7]], { theOpening: 1 });
  const event = Engine.applyMove(g, { pieceId: 'p0', r: 4, c: 3 });
  assert.ok(event.fired.some(x => x.rule === 'lockstep'));
  assert.equal(g.extra.player.src, 'lockstep');
  assert.equal(g.uses.player.theOpening, 1);
});

test('hidden specialists and the Half-Signed Will recipients do not publish their private combat marks', () => {
  const game = fight([['runner', 5, 3], ['seer', 5, 2, ['wakeStep']], ['banner', 7, 7]],
    [['captain', 4, 3], ['banner', 0, 7]], { specialistStep: true, lastWill: 1 });
  const event = Engine.applyMove(game, { pieceId: 'p0', r: 4, c: 3 });
  const seer = Engine.byId(game, 'p1');
  assert.equal(seer.combatMark.steps, 1);
  assert.equal(seer.combatMark.lastWill, 1);
  assert.equal(Engine.byId(Engine.viewFor(game, 'enemy'), seer.id).combatMark, undefined);
  assert.ok(!Engine.firedFor(event, 'enemy').some(e => e.data.kind === 'lastWill'));
});

test('The Shipping Office Articles offers distinct specialists and preserves the choices on reload', () => {
  for (const act of [1, 3, 6]) for (let seed = 1; seed <= 32; seed++) {
    const run = Run.newRun({ seed, start: 'grandarmy' });
    run.act = act;
    run.screen = 'reward';
    run.pending = { options: [], mixedReward: true };
    run.catalogOwed = { specialist: 1 };
    assert.ok(Run.chooseReward(run, null));
    const { options } = run.pending;
    assert.equal(options.length, 3);
    assert.equal(new Set(options.map(card => card.specialist)).size, 3);
    const saved = Run.sanitize(JSON.parse(JSON.stringify(run)));
    assert.deepEqual(saved.pending.options, options);
    assert.ok(Run.chooseReward(saved, 1));
    assert.equal(saved.army.at(-1).specialist, options[1].specialist);
    assert.equal(saved.screen, 'map');
  }
});

test('The Clerk and Charter settle after the master card, before advancing once', () => {
  let run = Run.newRun({ seed: 12, start: 'grandarmy' });
  run.act = 4;
  run.screen = 'reward';
  run.pending = { options: [{ kind: 'tactic', id: 'relay_baton' }], mixedReward: true, boss: true };
  run.catalogOwed = { clerk: 1, specialist: 1 };
  const silver = run.silver;
  assert.ok(Run.chooseReward(run, 0));
  assert.equal(run.act, 4);
  assert.equal(run.pending.catalogTitle, 'The Shipping Office Articles');
  assert.ok(Run.chooseReward(run, null));
  assert.ok(run.pending.clerkTraining);
  run = Run.sanitize(JSON.parse(JSON.stringify(run)));
  assert.ok(Run.chooseReward(run, null));
  assert.equal(run.act, 5);
  assert.equal(run.screen, 'map');
  assert.equal(run.silver, silver);
  assert.equal(Run.chooseReward(run, null), null);
});
