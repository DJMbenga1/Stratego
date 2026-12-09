'use strict';
/* The action economy (docs/ACTION_ECONOMY.md, js/grants.js): the grant system behind the `grants` flag. Without the flag
 * every source behaves as it always did (the whole suite and its fixtures say so); with it, earned extra actions wait
 * for one another on the pending list instead of being refused or overwritten, any of them may be declined, the turn's
 * ceiling replaces the move cap, and the safety limits hold. */
const test = require('node:test');
const assert = require('node:assert/strict');
const Engine = require('../js/engine.js');
const Run = require('../js/run.js');
require('../js/content.js');

// A built position on the 6x6 skirmish board (lakes at (2,1) (3,1) (2,4) (3,4)); every piece face up by a fight.
function hand(player, enemy, mods) {
  const s = Engine.createGame('skirmish');
  s.pieces = [];
  const mk = (id, owner, [type, r, c, extra]) => Object.assign({ id, owner, type, r, c, alive: true, revealed: true, seen: 'fight', mask: null, moved: false, movedFar: false,
    far: 0, steps: 0, lastFrom: null, quirks: [], moveOnce: 0, kills: 0, unit: null }, extra || {});
  player.forEach((x, i) => s.pieces.push(mk('p' + i, 'player', x)));
  enemy.forEach((x, i) => s.pieces.push(mk('e' + i, 'enemy', x)));
  s.phase = 'battle';
  s.turn = 'player';
  if (mods) {
    if (mods.player) Object.assign(s.mods.player, mods.player);
    if (mods.enemy) Object.assign(s.mods.enemy, mods.enemy);
  }
  Engine.fillUses(s);
  return s;
}
const go = (s, id, r, c) => Engine.applyMove(s, { pieceId: id, r, c });
const G = { xf_grants: 1 };
const srcs = s => Engine.pendingGrants(s, 'player').map(x => x.src + (x.armed ? '*' : ''));

test('the flags: a run carries the ones it names, every fight puts them on the player, unknown ids are dropped', () => {
  // Every flag is a base rule (the owner, 7 Dec 2026: "I want everything implemented into the game as the base rules"):
  // every run plays them all unless one is named off; 'classic' names every flag off but those the list names.
  const every = Object.keys(Engine.XFLAGS).sort();
  assert.deepEqual(Engine.standardFlags().sort(), every);
  // The first three made standard still carry .standard: they bank no action (experimentalOf reads the rest).
  assert.deepEqual(every.filter(k => Engine.XFLAGS[k].standard), ['committalConsent', 'sanityRebalance', 'wireSegments']);
  const run = Run.newRun({ seed: 9, start: 'grandarmy', flags: ['grants', 'nonsense'] });
  assert.deepEqual(Object.keys(run.flags).sort(), every, 'every flag, and the unknown id dropped');
  assert.deepEqual(Run.flagsOfRun(run).sort(), every);
  assert.equal(Run.experimentalOf(run), true);
  const plain = Run.newRun({ seed: 9, start: 'grandarmy' });
  assert.deepEqual(Run.flagsOfRun(plain).sort(), every, 'a run naming none plays every base rule');
  assert.equal(Run.experimentalOf(plain), true, 'the base rules bank actions');
  // The classic rules: every flag off but the ones named; an unknown id is still dropped.
  const classic = Run.newRun({ seed: 9, start: 'grandarmy', flags: ['classic', 'grants', 'nonsense'] });
  assert.deepEqual(Run.flagsOfRun(classic), ['grants']);
  assert.ok(Object.keys(classic.flags).every(k => Engine.XFLAGS[k]), 'no unknown id kept');
  assert.equal(Run.experimentalOf(classic), true);
  const bare = Run.newRun({ seed: 9, start: 'grandarmy', flags: ['classic'] });
  assert.deepEqual(Run.flagsOfRun(bare), []);
  assert.equal(Run.experimentalOf(bare), false);
  assert.equal(Run.experimentalOf(Run.newRun({ seed: 9, start: 'grandarmy', flags: ['classic', 'committalConsent', 'sanityRebalance', 'wireSegments'] })), false,
    'the first three made standard bank no action');
  // A rule named off stays off, and a save remembers it.
  const off = Run.newRun({ seed: 9, start: 'grandarmy', flags: { sanityRebalance: 0 } });
  assert.equal(off.flags.sanityRebalance, 0);
  assert.deepEqual(Run.flagsOfRun(off).sort(), every.filter(k => k !== 'sanityRebalance'));
  Run.setFlags(off, off.flags);
  assert.equal(off.flags.sanityRebalance, 0, 'kept off through a load');
  assert.deepEqual(Run.flagsOfRun(Run.newRun({ seed: 9, start: 'grandarmy', flags: ['-wireSegments'] })).sort(), every.filter(k => k !== 'wireSegments'));
  const all = Run.newRun({ seed: 9, start: 'grandarmy', flags: ['all'] });
  assert.deepEqual(Object.keys(all.flags).sort(), every);
  // Every fight puts the run's flags on the player (xf_<id>), and none named off; an expedition's own rule (a faction
  // flag naming its party) only in that expedition's descent (Run.factionFlagOpen).
  for (const [r, on, gone] of [[plain, 'grants', null], [classic, 'grants', 'rewardEconomy'], [off, 'grants', 'sanityRebalance']]) {
    Run.enterNode(r, r.map.rows[0].find(x => x.kind === 'fight').id);
    assert.ok(Run.lockLineup(r), Run.lockWhy(r));
    const m = r.fight.game.mods.player;
    for (const k of Run.flagsOfRun(r)) {
      const F = Engine.XFLAGS[k], foreign = F.group === 'faction' && F.party && F.party !== r.startId;
      assert.equal(m['xf_' + k], foreign ? undefined : 1, k);
    }
    assert.equal(m['xf_' + on], 1);
    if (gone) assert.ok(!m['xf_' + gone], gone + ' named off');
  }
  assert.equal(plain.fight.game.mods.player.xf_steelStep, 1, 'the Grand Army plays its own rules');
  assert.ok(!plain.fight.game.mods.player.xf_cleanGetaway, 'and not the Burglars\'');
  const s = hand([['captain', 4, 2], ['banner', 5, 3]], [['runner', 0, 2], ['banner', 0, 0]], { player: G });
  assert.equal(Engine.flagOn(s, 'player', 'grants'), true);
  assert.equal(Engine.flagOn(s, 'enemy', 'grants'), false);
  assert.equal(Engine.flagOn(Engine.viewFor(s, 'enemy'), 'player', 'grants'), true, 'a flag is public');
});

test('every source of extra actions is in the registry with a known type', () => {
  for (const [id, g] of Object.entries(Engine.GRANT_SOURCES)) {
    assert.ok(Engine.GRANT_TYPES[g.type], id + ' has a type');
    assert.ok(g.origin && g.what, id + ' says where it comes from and who acts');
  }
  for (const id of ['forward', 'breakthrough', 'chain', 'vengeance', 'steam', 'marshalOrder', 'lockstep', 'fleet', 'flywheel', 'specialistStep',
    'theOpening', 'funeralBell', 'redFuse', 'redCatalogue', 'ruthlessPursuit', 'peoplesArmy', 'emptyCartridge', 'rollingAdvance', 'generalsWhistle', 'seatThief'])
    assert.ok(Engine.GRANT_SOURCES[id], id + ' is registered');
});

test('without the flag a primed Forward! is lost to the step its first move earned; with it both are kept', () => {
  const build = mods => hand([['captain', 4, 2], ['major', 5, 0], ['runner', 5, 5], ['banner', 5, 3]],
    [['runner', 3, 2], ['banner', 0, 0], ['major', 0, 5]], { player: Object.assign({ forward: 1, breakthrough: 1 }, mods) });
  const old = build({});
  Engine.useAction(old, 'player', 'forward', null);
  go(old, 'p0', 3, 2);
  assert.deepEqual(srcs(old), ['breakthrough*'], 'the old single slot: Forward!\'s follow-up was overwritten');
  const s = build(G);
  Engine.useAction(s, 'player', 'forward', null);
  go(s, 'p0', 3, 2);
  assert.deepEqual(srcs(s), ['forward*', 'breakthrough']);
  // The follow-up: a different soldier.
  assert.ok(Engine.legalMoves(s, 'player').every(m => m.pieceId !== 'p0'));
  go(s, 'p1', 4, 0);
  assert.equal(s.turn, 'player');
  assert.deepEqual(srcs(s), ['breakthrough*'], 'the step comes next');
  assert.ok(Engine.legalMoves(s, 'player').every(m => m.pieceId === 'p0'));
  go(s, 'p0', 3, 3);
  assert.equal(s.turn, 'enemy');
});

test('two relics on one kill: The Storming Ladder and the Marshal\'s Order both come, in order', () => {
  const build = mods => hand([['captain', 4, 2, { quirks: ['marshalOrder'] }], ['major', 3, 3], ['banner', 5, 5]],
    [['runner', 3, 2], ['banner', 0, 0], ['major', 0, 5]], { player: Object.assign({ breakthrough: 1 }, mods) });
  const old = build({});
  go(old, 'p0', 3, 2);
  assert.deepEqual(srcs(old), ['breakthrough*'], 'the old rule: the order stood aside');
  const s = build(G);
  go(s, 'p0', 3, 2);
  assert.deepEqual(srcs(s), ['breakthrough*', 'marshalOrder']);
  // Stay (Z) passes the step; the order arms next instead of the turn passing.
  assert.ok(Engine.useAction(s, 'player', 'stay', null));
  assert.equal(s.turn, 'player');
  assert.deepEqual(srcs(s), ['marshalOrder*']);
});

test('The Storming Ladder and the Signaller’s Flags need no pairing: the chain waits on the list', () => {
  const s = hand([['captain', 4, 2], ['major', 5, 0], ['banner', 5, 5]],
    [['runner', 3, 2], ['banner', 0, 0], ['major', 0, 5]], { player: Object.assign({ breakthrough: 1, chain: 1 }, G) });
  go(s, 'p0', 3, 2);
  assert.deepEqual(srcs(s), ['breakthrough*', 'chain']);
  assert.equal(s.extra.player.thenChain, false);
  go(s, 'p0', 3, 3);
  assert.deepEqual(srcs(s), ['chain*']);
  assert.ok(Engine.legalMoves(s, 'player').every(m => m.pieceId === 'p1'), 'the chain: a soldier that has not moved');
});

test('Take another first swaps the armed grant with a pending one; Decline all passes up every grant', () => {
  const s = hand([['captain', 4, 2, { quirks: ['marshalOrder'] }], ['major', 3, 3], ['banner', 5, 5]],
    [['runner', 3, 2], ['banner', 0, 0], ['major', 0, 5]], { player: Object.assign({ breakthrough: 1 }, G) });
  go(s, 'p0', 3, 2);
  assert.ok(Engine.canAction(s, 'player', 'grantFirst'));
  assert.ok(Engine.useAction(s, 'player', 'grantFirst', 0));
  assert.deepEqual(srcs(s), ['marshalOrder*', 'breakthrough']);
  assert.ok(Engine.canAction(s, 'player', 'declineAll'));
  assert.ok(Engine.useAction(s, 'player', 'declineAll', null));
  assert.deepEqual(srcs(s), []);
  assert.equal(s.turn, 'enemy', 'classic rules: the one move is made, so the turn passes');
});

test('Decline (Z) answers any armed grant with the flag, and none of the old ones without it', () => {
  const build = mods => hand([['captain', 4, 2], ['major', 5, 0], ['banner', 5, 5]],
    [['runner', 3, 2], ['banner', 0, 0], ['major', 0, 5]], { player: Object.assign({ chain: 1 }, mods) });
  const old = build({});
  go(old, 'p0', 3, 2);
  assert.equal(old.extra.player.src, 'chain');
  assert.equal(Engine.canAction(old, 'player', 'decline'), false);
  const s = build(G);
  go(s, 'p0', 3, 2);
  assert.equal(s.extra.player.src, 'chain');
  assert.ok(Engine.canAction(s, 'player', 'decline'));
  Engine.useAction(s, 'player', 'decline', null);
  assert.equal(s.turn, 'enemy');
});

test('the horrors\' ceiling: eight moves a turn with the flag, the old three or four without it; yours has none', () => {
  const s = hand([['captain', 4, 2], ['banner', 5, 5]], [['runner', 0, 2], ['banner', 0, 0]], { player: {}, enemy: {} });
  assert.equal(Engine.maxMoves(s, 'enemy'), 3);
  s.mods.enemy.coord = 1;
  assert.equal(Engine.maxMoves(s, 'enemy'), 4);
  s.mods.enemy.xf_grants = 1;
  assert.equal(Engine.maxMoves(s, 'enemy'), Engine.ACTION_CEILING);
  assert.equal(Engine.ACTION_CEILING, 8);
  // The owner, 7 December 2026: the AI has a limit of extra actions a turn, the player none.
  assert.equal(Engine.maxMoves(s, 'player'), Infinity);
  s.mods.player.coord = 1; s.mods.player.xf_grants = 1; s.mods.player.chain = 3;
  assert.equal(Engine.maxMoves(s, 'player'), Infinity);
});

test('the turn\'s grants are counted: past the ceiling a horrors\' source is refused; yours never is', () => {
  const s = hand([['captain', 4, 2], ['major', 5, 0], ['banner', 5, 5]], [['runner', 3, 2], ['banner', 0, 0], ['major', 0, 5]], { player: Object.assign({ chain: 1 }, G), enemy: G });
  s.memo.enemy.grantLog = { key: 0, n: Engine.GRANT_CEILING, src: {} };
  assert.equal(Engine.grantBlocked(s, 'enemy', 'chain', null, false), true, 'the horrors stop at the ceiling');
  s.memo.player.grantLog = { key: 0, n: Engine.GRANT_CEILING * 4, src: { chain: Engine.SOURCE_CEILING * 4 } };
  assert.equal(Engine.grantBlocked(s, 'player', 'chain', null, false), false, 'your side has no ceiling');
  go(s, 'p0', 3, 2);
  assert.deepEqual(srcs(s), ['chain*'], 'the chain is granted past where the ceiling stood');
  assert.equal(s.uses.player.chain, 2);
});

test('your turn has no cap of moves: a turn of many moves still takes an extra move; the horrors\' stops at three', () => {
  // Classic rules (no flag): the horrors' third move ends their turn's extras; yours goes on while a source gives.
  const s = hand([['captain', 4, 2], ['major', 5, 0], ['banner', 5, 5]], [['runner', 0, 2], ['major', 2, 4], ['banner', 0, 0]]);
  s.movedThisTurn.player = new Array(12).fill('p1');
  assert.equal(Engine.armRefusal(s, 'player', { src: 'test' }), null, 'twelve moves made, and another may be armed');
  s.turn = 'enemy';
  s.movedThisTurn.enemy = ['e1', 'e1', 'e1'];
  assert.equal(Engine.armRefusal(s, 'enemy', { src: 'test' }), 'three moves a turn at most');
});

test('a source never triggers itself: Fleet\'s run again is not given by a run made under it', () => {
  const s = hand([['runner', 5, 0, { quirks: ['fleet', 'fleet', 'fleet'] }], ['banner', 5, 5]], [['major', 0, 3], ['banner', 0, 0]], { player: G });
  go(s, 'p0', 3, 0);
  assert.equal(s.extra.player && s.extra.player.src, 'fleet');
  go(s, 'p0', 1, 0);
  assert.equal(s.turn, 'enemy', 'one run again, never a chain of them');
});

test('the other side never sees a grant only its holder knows on the pending list', () => {
  const s = hand([['captain', 4, 2], ['banner', 5, 5]], [['runner', 0, 2], ['banner', 0, 0]], { player: G });
  s.memo.player.xQueue = { key: 0, list: [{ src: 'fleet', lock: { only: 'p0' } }, { src: 'marshalOrder', ownerOnly: true, lock: { among: ['p0'] } }, { src: 'chain', lock: { not: [] } }] };
  s.memo.player.grantLog = { key: 0, n: 3, src: { fleet: 1, marshalOrder: 1, chain: 1 } };
  const theirs = Engine.viewFor(s, 'enemy');
  assert.deepEqual(theirs.memo.player.xQueue.list.map(x => x.src), ['chain']);
  assert.equal(theirs.memo.player.grantLog, undefined);
  assert.equal(Engine.viewFor(s, 'player').memo.player.xQueue.list.length, 3);
});

test('a Strike must attack, and an Advance arms its attack after its move', () => {
  const s = hand([['captain', 4, 2], ['major', 5, 0], ['banner', 5, 5]], [['runner', 2, 2], ['banner', 0, 0], ['major', 0, 5]], { player: G });
  assert.equal(Engine.armExtra(s, 'player', { src: 'test', lock: { only: 'p0' }, attackOnly: true }), false, 'no attack in reach: no Strike');
  assert.ok(Engine.armExtra(s, 'player', { src: 'test', lock: { only: 'p0' }, noAttack: true, then: { attackOnly: true } }));
  go(s, 'p0', 3, 2);
  assert.equal(s.turn, 'player');
  assert.ok(s.extra.player.attackOnly);
  assert.deepEqual(Engine.legalMoves(s, 'player').map(m => m.attack), ['e0']);
});

test('the emergency guard ends a horrors\' turn that runs away, whatever is pending; yours never ends that way', () => {
  const s = hand([['captain', 4, 2], ['major', 5, 0], ['banner', 5, 5]], [['runner', 0, 2], ['major', 2, 4], ['banner', 0, 0]], { player: G, enemy: G });
  s.turn = 'enemy';
  s.movedThisTurn.enemy = new Array(Engine.EMERGENCY_MOVES).fill('e1');
  assert.equal(Engine.armRefusal(s, 'enemy', { src: 'test', counted: true }), 'the turn ran away');
  s.turn = 'player';
  s.movedThisTurn.player = new Array(Engine.EMERGENCY_MOVES * 2).fill('p1');
  // In the game (a page) your turn has no guard; in Node the simulations' guard stops a bot's endless turn.
  const was = Engine.SIM_GUARD.moves;
  assert.ok(was > 0, 'the simulations have a guard');
  assert.equal(Engine.armRefusal(s, 'player', { src: 'test', counted: true }), 'the turn ran away');
  Engine.SIM_GUARD.moves = null;
  try { assert.equal(Engine.armRefusal(s, 'player', { src: 'test', counted: true }), null); } finally { Engine.SIM_GUARD.moves = was; }
});
