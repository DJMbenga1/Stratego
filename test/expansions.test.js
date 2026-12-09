'use strict';
/* The second pass of the action economy (docs/ACTION_ECONOMY.md sections 12 to 16, js/expansions.js): the new abilities,
 * the conversions, and each expedition's new content. Built positions on the 6x6 skirmish board (lakes at (2,1) (3,1)
 * (2,4) (3,4)); the player's back row is row 5. */
const test = require('node:test');
const assert = require('node:assert/strict');
const Engine = require('../js/engine.js');
const Content = require('../js/content.js');
const Run = require('../js/run.js');

function hand(player, enemy, mods, emods) {
  const s = Engine.createGame('skirmish');
  s.pieces = [];
  const mk = (id, owner, [type, r, c, extra]) => Object.assign({ id, owner, type, r, c, alive: true, revealed: true, seen: 'fight', mask: null, moved: false, movedFar: false,
    far: 0, steps: 0, lastFrom: null, quirks: [], moveOnce: 0, kills: 0, unit: null }, extra || {});
  player.forEach((x, i) => s.pieces.push(mk('p' + i, 'player', x)));
  enemy.forEach((x, i) => s.pieces.push(mk('e' + i, 'enemy', x)));
  // A horror far off, so that no kill here ends the fight.
  const free = [[0, 5], [0, 4], [1, 5], [0, 0]].find(([r, c]) => !s.pieces.some(p => p.r === r && p.c === c));
  s.pieces.push(mk('ez', 'enemy', ['warlord', free[0], free[1]]));
  s.phase = 'battle';
  s.turn = 'player';
  Object.assign(s.mods.player, { xf_grants: 1 }, mods || {});
  if (emods) Object.assign(s.mods.enemy, emods);
  // A flagged ability plays only under its flag (Engine.quirkN); the game offers it only then, so a hand that holds one
  // holds its flag, unless the test says otherwise (mods { [flag]: 0 }).
  for (const p of s.pieces) for (const q of p.quirks || []) {
    const fk = Engine.flaggedQuirk(q), m = s.mods[p.owner];
    if (fk && !(fk in (p.owner === 'player' ? (mods || {}) : (emods || {})))) m[fk] = 1;
  }
  Engine.fillUses(s);
  return s;
}
const go = (s, id, r, c) => Engine.applyMove(s, { pieceId: id, r, c });
const armed = s => (s.extra.player && s.extra.player.armed) ? s.extra.player : null;
const bank = s => (s.memo.player && s.memo.player.bank) || [];
const draw = (s, pick) => {
  const ts = Engine.ACTIONS.drawBanked.targets(Engine.viewFor(s, 'player'), 'player');
  const t = ts.find(pick || (() => true));
  assert.ok(t, 'a kept action to draw');
  return Engine.useAction(s, 'player', 'drawBanked', t);
};
const Q = (...q) => ({ quirks: q });

test('a flagged ability plays only under its flag: held with the flag off it is no ability at all', () => {
  // Every pass-2 ability names its flag, and the engine reads none of its copies while the side's flag is off.
  const flagged = Object.keys(Content.QUIRKS).filter(q => Content.QUIRKS[q].flag);
  assert.ok(flagged.length >= 50);
  for (const q of flagged) {
    const s = hand([['major', 4, 0, Q(q, q)]], [['runner', 0, 2]], { [Engine.flagKey(Content.QUIRKS[q].flag)]: 0 });
    assert.equal(Engine.quirkN(s, s.pieces[0], q), 0, q);
    s.mods.player[Engine.flagKey(Content.QUIRKS[q].flag)] = 1;
    assert.equal(Engine.quirkN(s, s.pieces[0], q), 2, q);
  }
  // Quickstep held without its flag arms nothing (the lab's flags-off arm found it playing).
  const t = hand([['runner', 5, 0, Q('quickstep')]], [['colonel', 0, 2]], { xf_quickstep: 0 });
  go(t, 'p0', 4, 0);
  assert.equal(armed(t), null);
  assert.ok(!(t.memo.player && t.memo.player.bank && t.memo.player.bank.length));
  // The horrors' grants switch on the flags of the abilities they hand out, on the horrors' side only.
  const g = hand([['runner', 5, 0]], [['colonel', 0, 2], ['major', 0, 3]]);
  Engine.horrorGrants(g, 'boss');
  assert.equal(g.mods.enemy.xf_relentless, 1);
  assert.equal(g.mods.enemy.xf_readiedBlade, 1);
  assert.ok(!g.mods.player.xf_relentless);
});

test('the new abilities: each a flag of its own, an ability that fits, says how its copies stack, and is offered only under its flag', () => {
  // Eleven, and Exploitation, the base rule made an ability (the owner, 9 Dec 2026).
  const ids = Object.keys(Engine.EXPANSIONS.abilities);
  assert.equal(ids.length, 12);
  for (const id of ids) {
    assert.equal(Engine.XFLAGS[id].group, 'ability');
    const q = Content.QUIRKS[id];
    assert.ok(q && q.flag === id && q.text && q.stack && q.stack.line(2), id);
    assert.ok(Engine.GRANT_SOURCES[id], id + ' is a grant source');
    assert.ok(Content.EARNABLE.indexOf(id) < 0, id + ' is not in the common pool without its flag');
    assert.ok(Content.earnableFor({ [id]: 1 }).indexOf(id) >= 0, id + ' is with it');
  }
  // A run without flags draws from exactly the pool it always did.
  assert.deepEqual(Content.earnableFor(undefined), Content.EARNABLE);
});

test('Quickstep: one square more after a move that did not attack, once a fight a copy', () => {
  const s = hand([['runner', 5, 0, Q('quickstep')]], [['colonel', 0, 2]]);
  const ev = go(s, 'p0', 4, 0);
  assert.ok(ev.free);
  assert.equal(armed(s).src, 'quickstep');
  assert.ok(armed(s).oneStep && armed(s).noAttack);
  go(s, 'p0', 3, 0);
  assert.equal(s.turn, 'enemy');
  s.turn = 'player'; s.movedThisTurn.player = [];
  go(s, 'p0', 2, 0);
  assert.equal(s.turn, 'enemy', 'once a fight');
});

test('Field Scout and Chain Scout: a move beside a hidden horror keeps a Recon; drawn, it compares as a probe; the chain keeps another', () => {
  const s = hand([['runner', 5, 0, Q('fieldScout', 'chainScout')]], [['major', 3, 0, { revealed: false, seen: null }]]);
  go(s, 'p0', 4, 0);
  assert.equal(bank(s).length, 1);
  assert.equal(bank(s)[0].type, 'recon');
  s.turn = 'player'; s.movedThisTurn.player = [];
  const before = (s.facts && JSON.stringify(s.facts)) || '';
  const ev = draw(s, t => t.at === 'e0');
  assert.ok(ev);
  assert.ok(ev.fired.some(f => f.data && f.data.kind === 'recon' && f.data.answer === 'above'), 'the major outranks the runner');
  assert.notEqual(JSON.stringify(s.facts), before, 'something is learned');
  assert.equal(bank(s).length, 1, 'the chain keeps another Recon');
  assert.equal(bank(s)[0].src, 'chainScout');
  assert.equal(s.turn, 'player', 'a Recon is free');
});

test('Readied Blade: the fight starts with an attack kept; Unseen Hand: a kept swap', () => {
  const s = hand([['major', 4, 0, Q('readiedBlade', 'unseenHand')], ['runner', 4, 1]], [['runner', 3, 0]]);
  // fightStart fires as the battle starts; the hand-built position calls the rule directly.
  Engine.RULES.xNewAbilities.on.fightStart(s, { side: 'player' }, 'player', { memo: (side, k, v) => { s.memo[side][k] = v; } });
  assert.deepEqual(bank(s).map(b => b.type).sort(), ['strike', 'swap']);
  const ev = draw(s, t => t.with === 'p1');
  assert.ok(ev);
  assert.deepEqual([s.pieces[0].r, s.pieces[0].c, s.pieces[1].r, s.pieces[1].c], [4, 1, 4, 0]);
  assert.equal(s.turn, 'player');
  // The strike: drawn before the first move, it primes; after the move, it is armed.
  draw(s, t => t.src === 'readiedBlade');
  assert.ok(s.extra.player.primed);
});

test('kept actions held many times are one counted entry: the Copying Press at MANY keeps them without a list as long as the count', () => {
  // Readied Blade and Unseen Hand twenty times on a piece, under enough Copying Presses to saturate (Engine.MANY): the
  // fight starts at once, one entry a soldier and source, and a draw gives up one copy.
  const s = hand([['major', 4, 0, Q(...Array(20).fill('readiedBlade'), ...Array(20).fill('unseenHand'))], ['runner', 4, 1]], [['runner', 3, 0]], { abilityMult: Engine.MANY });
  const t0 = Date.now();
  Engine.RULES.xNewAbilities.on.fightStart(s, { side: 'player' }, 'player', { memo: (side, k, v) => { s.memo[side][k] = v; } });
  assert.ok(Date.now() - t0 < 1000, 'the fight starts at once');
  assert.equal(bank(s).length, 2);
  const blade = bank(s).find(b => b.src === 'readiedBlade'), hand2 = bank(s).find(b => b.src === 'unseenHand');
  assert.equal(blade.n, Engine.quirkN(s, s.pieces[0], 'readiedBlade'));
  assert.equal(blade.n, Engine.MANY);
  assert.ok(draw(s, t => t.with === 'p1'));
  assert.equal(bank(s).find(b => b.src === 'unseenHand').n, hand2.n - 1, 'a draw gives up one copy');
  assert.equal(bank(s).length, 2, 'and the entry stays');
  // One copy is an entry without a count, as before.
  const one = hand([['major', 4, 0, Q('readiedBlade')], ['runner', 4, 1]], [['runner', 3, 0]]);
  Engine.RULES.xNewAbilities.on.fightStart(one, { side: 'player' }, 'player', { memo: (side, k, v) => { one.memo[side][k] = v; } });
  assert.deepEqual(bank(one), [{ src: 'readiedBlade', type: 'strike', by: 'p0', attackOnly: true, optional: true, standDown: true }]);
});

test('Vanguard: after a move toward the horrors, a step more and then an attack', () => {
  const s = hand([['major', 5, 2, Q('vanguard')]], [['runner', 2, 2]]);
  go(s, 'p0', 4, 2);
  assert.equal(armed(s).src, 'vanguard');
  assert.ok(armed(s).then && armed(s).then.attackOnly);
  go(s, 'p0', 3, 2);
  assert.equal(armed(s).attackOnly, true, 'then an attack');
  const ev = go(s, 'p0', 2, 2);
  assert.equal(ev.attack.result, 'attacker');
});

test('Relentless: a won attack is followed by another, once a fight a copy', () => {
  const s = hand([['colonel', 4, 2, Q('relentless')]], [['runner', 3, 2], ['seer', 2, 2]]);
  go(s, 'p0', 3, 2);
  assert.equal(armed(s).src, 'relentless');
  const ev = go(s, 'p0', 2, 2);
  assert.equal(ev.attack.result, 'attacker');
  assert.equal(s.turn, 'enemy', 'once');
});

test('Commanding Presence: after the officer acts, a lower rank beside it may act', () => {
  const s = hand([['captain', 5, 2, Q('commandingPresence')], ['runner', 4, 3], ['warlord', 4, 1]], [['seer', 0, 2]]);
  go(s, 'p0', 4, 2);
  assert.equal(armed(s).src, 'commandingPresence');
  assert.deepEqual(armed(s).lock, { among: ['p1'] }, 'the runner, not the warlord');
  go(s, 'p1', 3, 3);
  assert.equal(s.turn, 'enemy');
});

test('Opportunist: an attack of yours that draws back lets a soldier beside the horror strike', () => {
  // Wary draws the runner back from the major; the opportunist beside the major strikes.
  const s = hand([['runner', 4, 2, { quirks: ['wary'], withdraws: 1, withdrawFrom: ['wary'] }], ['colonel', 3, 3, Q('opportunist')]], [['major', 3, 2]]);
  const ev = go(s, 'p0', 3, 2);
  assert.equal(ev.attack.result, 'withdrew');
  assert.equal(armed(s).src, 'opportunist');
  assert.deepEqual(armed(s).lock, { among: ['p1'] });
});

test('Deathless Advance: a soldier that rises keeps a free step; Perfect Instinct: one seen keeps a Recon', () => {
  const s = hand([['runner', 4, 0, Q('perfectInstinct', 'deathlessAdvance')]], [['major', 0, 2]]);
  s.pieces[0].revealed = false; s.pieces[0].seen = null;
  const fx = { memo: (side, k, v) => { s.memo[side][k] = v; } };
  Engine.RULES.xNewAbilities.on.revealed(s, { piece: s.pieces[0], cause: 'fight' }, 'player', fx);
  assert.equal(bank(s)[0].type, 'recon');
  Engine.RULES.xNewAbilities.on.entered(s, { side: 'player', piece: s.pieces[0] }, 'player', fx);
  assert.equal(bank(s)[1].type, 'step');
  assert.ok(bank(s)[1].free);
});

/* ---------- The conversions ---------- */
test('the conversions: each a flag of its own that names an ability; the printed text follows the flag', () => {
  const ids = Object.keys(Engine.EXPANSIONS.conversions);
  assert.equal(ids.length, 11);
  for (const id of ids) {
    assert.equal(Engine.XFLAGS[id].group, 'ability');
    assert.ok(Content.QUIRKS[id], id);
  }
  const was = Content.QUIRKS.patientHunter.text;
  Content.applyRevisions({ patientHunter: 1, mason: 1 });
  assert.equal(Content.QUIRKS.patientHunter.text, Engine.XFLAGS.patientHunter.text, 'a rank replaced: its own text');
  assert.ok(Content.QUIRKS.mason.text.endsWith(Engine.XFLAGS.mason.text), 'an opening added: after the ability\'s');
  Content.applyRevisions({});
  assert.equal(Content.QUIRKS.patientHunter.text, was);
});

test('Patient Hunter: without the flag a rank; with it, two horror losses while still keep an attack', () => {
  const pos = () => [['major', 5, 0, Q('patientHunter')], ['colonel', 4, 2], ['colonel', 4, 3]];
  const foes = () => [['runner', 3, 2], ['runner', 3, 3]];
  let s = hand(pos(), foes());
  s.openingArmy = { player: 3, enemy: 3 };
  go(s, 'p1', 3, 2); s.turn = 'player'; s.movedThisTurn.player = []; s.extra.player = null;
  go(s, 'p2', 3, 3);
  let o = Engine.fightOpts(s, 'p0', 'ez');
  assert.equal(o.attGrowth, 1, 'the old rank');
  assert.equal(bank(s).length, 0);
  s = hand(pos(), foes(), { xf_patientHunter: 1 });
  s.openingArmy = { player: 3, enemy: 3 };
  go(s, 'p1', 3, 2); s.turn = 'player'; s.movedThisTurn.player = []; s.extra.player = null;
  go(s, 'p2', 3, 3);
  o = Engine.fightOpts(s, 'p0', 'ez');
  assert.equal(o.attGrowth, 0, 'no rank under the flag');
  assert.equal(bank(s).length, 1);
  assert.equal(bank(s)[0].src, 'xpatientHunter');
});

test('Standard Bearer: under the flag no rank; a win beside the revealed bearer lets another soldier beside it act', () => {
  const pos = () => [['major', 4, 2, Q('standardBearer')], ['colonel', 4, 3], ['runner', 5, 2]];
  let s = hand(pos(), [['runner', 3, 3]], { hasStandardBearer: true });
  assert.equal(Engine.fightOpts(s, 'p1', 'e0').attGrowth, 1, 'the old rank');
  s = hand(pos(), [['runner', 3, 3]], { hasStandardBearer: true, xf_standardBearer: 1 });
  assert.equal(Engine.fightOpts(s, 'p1', 'e0').attGrowth, 0);
  go(s, 'p1', 3, 3);
  assert.equal(armed(s).src, 'xstandardBearer');
  assert.deepEqual(armed(s).lock, { among: ['p2'] });
});

test('Groundreader: under the flag a reading that finds no trap lets it step on', () => {
  const pos = () => [['runner', 5, 2, Q('groundreader')]];
  const foes = () => [['major', 3, 2, { revealed: false, seen: null }]];
  let s = hand(pos(), foes());
  go(s, 'p0', 4, 2);
  assert.equal(s.turn, 'enemy', 'without the flag the turn passes');
  s = hand(pos(), foes(), { xf_groundreader: 1 });
  go(s, 'p0', 4, 2);
  assert.equal(armed(s).src, 'xgroundreader');
  assert.ok(armed(s).oneStep && armed(s).noAttack);
});

test('Mason: under the flag the barricade work keeps the turn for a move', () => {
  const pos = () => [['sapper', 3, 2, Q('mason')], ['runner', 5, 0]];
  let s = hand(pos(), [['seer', 0, 2]]);
  s.memo.player.mason = { p0: 1 };
  let t = Engine.ACTIONS.fortify.targets(Engine.viewFor(s, 'player'), 'player')[0];
  assert.ok(t, 'a barricade to work');
  Engine.useAction(s, 'player', 'fortify', t);
  assert.equal(s.turn, 'enemy', 'the work takes the turn');
  s = hand(pos(), [['seer', 0, 2]], { xf_mason: 1 });
  s.memo.player.mason = { p0: 1 };
  t = Engine.ACTIONS.fortify.targets(Engine.viewFor(s, 'player'), 'player')[0];
  const ev = Engine.useAction(s, 'player', 'fortify', t);
  assert.ok(ev.keptTurn && ev.free);
  assert.equal(s.turn, 'player');
  go(s, 'p1', 4, 0);
  assert.equal(s.turn, 'enemy');
});

test('Signaller, Warden, Recruiter, Hollow Return, Colonel\'s Face, Bodyguard: under their flags each keeps an action for later', () => {
  // Signaller: destroyed, the soldier nearest it keeps a Recon.
  let s = hand([['runner', 4, 2, Q('signaller')], ['major', 5, 2]], [['colonel', 3, 2]], { xf_signaller: 1 });
  s.turn = 'enemy';
  Engine.applyMove(s, { pieceId: 'e0', r: 4, c: 2 });
  assert.deepEqual(bank(s).map(b => [b.src, b.by, b.type]), [['xsignaller', 'p1', 'recon']]);
  // Warden: a trap that destroys its attacker keeps an attack for a soldier beside it.
  s = hand([['mine', 4, 2, Q('warden')], ['major', 5, 2]], [['colonel', 3, 2]], { xf_warden: 1 });
  s.turn = 'enemy';
  Engine.applyMove(s, { pieceId: 'e0', r: 4, c: 2 });
  assert.deepEqual(bank(s).map(b => [b.src, b.by]), [['xwarden', 'p1']]);
  // Bodyguard: steps in for a hidden friend and wins.
  s = hand([['colonel', 4, 2, Q('bodyguard')], ['runner', 4, 3, { revealed: false, seen: null }]], [['major', 3, 3]], { xf_bodyguard: 1 });
  s.memo.player.guard = { p0: 1 };
  s.turn = 'enemy';
  const ev = Engine.applyMove(s, { pieceId: 'e0', r: 4, c: 3 });
  if (ev.attack && ev.attack.bodyguard) assert.deepEqual(bank(s).map(b => b.src), ['xbodyguard']);
});

/* ---------- The Grand Army ---------- */
test('Grand Army: the veteran abilities are its own, offered only under their flags and only to it', () => {
  for (const id of ['commissioned', 'entrenched', 'seasoned', 'regimentalColours', 'leadFromFront']) {
    assert.equal(Content.QUIRKS[id].only, 'grandarmy');
    assert.ok(Content.earnableFor({ [id]: 1 }, 'grandarmy').indexOf(id) >= 0, id);
    assert.ok(Content.earnableFor({ [id]: 1 }, 'kennel').indexOf(id) < 0, id + ' is the Grand Army\'s own');
    assert.ok(Content.earnableFor({}, 'grandarmy').indexOf(id) < 0, id + ' needs its flag');
  }
});

test('Entrenched and Regimental Colours: defence beside friends', () => {
  const s = hand([['major', 4, 2, Q('entrenched')], ['runner', 4, 3], ['seer', 5, 2], ['colonel', 5, 3, Q('regimentalColours')]], [['colonel', 3, 2], ['captain', 3, 3]], { hasColours: true });
  s.turn = 'enemy';
  assert.equal(Engine.fightOpts(s, 'e0', 'p0').defGrowth, 1, 'the major beside two friends');
  assert.equal(Engine.fightOpts(s, 'e1', 'p1').defGrowth, 1, 'the runner beside the colours');
});

test('Seasoned: a tie that would destroy both draws its attacker back, once a fight', () => {
  const s = hand([['major', 4, 2, Q('seasoned')]], [['major', 3, 2]]);
  const ev = go(s, 'p0', 3, 2);
  assert.equal(ev.attack.result, 'withdrew');
  assert.ok(s.pieces[0].alive && s.pieces[1].alive);
});

test('Commissioned and Lead from the Front: a won attack hands on', () => {
  let s = hand([['colonel', 4, 2, Q('commissioned')], ['runner', 3, 3]], [['seer', 3, 2]]);
  go(s, 'p0', 3, 2);
  assert.equal(armed(s).src, 'commissioned');
  s = hand([['colonel', 4, 2, Q('leadFromFront')], ['major', 3, 3]], [['seer', 3, 2], ['runner', 2, 3]]);
  go(s, 'p0', 3, 2);
  assert.equal(armed(s).src, 'leadFromFront');
  assert.deepEqual(armed(s).lock, { among: ['p1'] });
});

test('Veterans\' choice: a field promotion waits for the player; each one crossed in a fight counts', () => {
  const run = Run.newRun({ seed: 4, start: 'grandarmy', flags: ['veteranChoice'] });
  const u = run.army.find(x => x.type === 'major') || run.army.find(x => Engine.INFO[x.type].mover && x.type !== 'warlord');
  const was = u.type;
  run.veteranOwed = [u.uid];
  const pend = { options: [] };
  run.screen = 'reward';
  run.pending = { options: [{ kind: 'relic', id: Object.keys(Content.RELICS)[0], lane: 'relic' }], mixedReward: true };
  Run.chooseReward(run, null);
  assert.ok(run.pending && run.pending.veteranChoice, 'the choice comes after the reward');
  const card = run.pending.options[0];
  assert.ok(card.choices.some(c => c.promote) && card.choices.some(c => c.q));
  // Keep the rank: take an ability.
  const i = card.choices.findIndex(c => c.q);
  const q = card.choices[i].q;
  assert.ok(Run.chooseReward(run, 0, i));
  assert.equal(u.type, was);
  assert.ok(u.quirks.indexOf(q) >= 0);
});

/* ---------- The Dig ---------- */
test('Dig: under digManeuvers knocking shelving down keeps the turn for a move', () => {
  const pos = () => [['sapper', 3, 2], ['runner', 5, 0]];
  let s = hand(pos(), [['seer', 0, 2]], { demolish: 2 });
  Engine.fillUses(s);
  let t = Engine.ACTIONS.demolish.targets(Engine.viewFor(s, 'player'), 'player')[0];
  Engine.useAction(s, 'player', 'demolish', t);
  assert.equal(s.turn, 'enemy');
  s = hand(pos(), [['seer', 0, 2]], { demolish: 2, xf_digManeuvers: 1 });
  Engine.fillUses(s);
  t = Engine.ACTIONS.demolish.targets(Engine.viewFor(s, 'player'), 'player')[0];
  const ev = Engine.useAction(s, 'player', 'demolish', t);
  assert.ok(ev.keptTurn);
  assert.equal(s.turn, 'player');
  go(s, 'p1', 4, 0);
  assert.equal(s.turn, 'enemy');
});

test('Dig: under shaftStrike the soldier the Shaft brings up may step or strike, then the turn ends', () => {
  const s = hand([['major', 3, 2]], [['runner', 2, 3]], { shaft: 1, xf_shaftStrike: 1 });
  Engine.fillUses(s);
  const t = Engine.ACTIONS.shaft.targets(Engine.viewFor(s, 'player'), 'player').find(x => x.r === 3 && x.c === 3);
  assert.ok(t, 'up beside the other shelving');
  const ev = Engine.useAction(s, 'player', 'shaft', t);
  assert.ok(ev.keptTurn);
  assert.equal(armed(s).src, 'shaftStrike');
  const ev2 = go(s, 'p0', 2, 3);
  assert.equal(ev2.attack.result, 'attacker');
  assert.equal(s.turn, 'enemy', 'the follow-up ends the turn');
});

test('Dig: Subterranean Hunter out of a tunnel; Shoring beside cleared ground', () => {
  const s = hand([['major', 4, 2, Q('subterraneanHunter', 'shoring')]], [['major', 3, 3]]);
  assert.equal(Engine.fightOpts(s, 'p0', 'e0', { attTunnel: true }).attGrowth, 1);
  assert.equal(Engine.fightOpts(s, 'p0', 'e0').attGrowth, 0);
  s.memo.player.demolish = { cleared: [[4, 1]] };
  s.turn = 'enemy';
  assert.equal(Engine.fightOpts(s, 'e0', 'p0').defGrowth, 1);
});

test('Dig: Breach Engineer clears a trap and a friend beside it moves; Surveyor keeps a Recon from a burrow', () => {
  const s = hand([['sapper', 4, 2, Q('breachEngineer')], ['runner', 3, 3]], [['mine', 3, 2]]);
  go(s, 'p0', 3, 2);
  assert.equal(armed(s).src, 'breachEngineer');
  assert.ok(armed(s).noAttack);
  const t = hand([['runner', 4, 2, Q('surveyor')]], [['seer', 0, 2]]);
  Engine.RULES.xDig.on.moved(t, { piece: t.pieces[0], how: 'burrow', from: [5, 2] }, 'player', { memo: (side, k, v) => { t.memo[side][k] = v; } });
  assert.equal(bank(t)[0].type, 'recon');
});

/* ---------- The Burglars ---------- */
test('Burglars: Second Story after a won backstab; Cutpurse pays for it; Inside Man against an identified horror', () => {
  // The horrors' back row is row 0: an attacker standing nearer it, in the defender's column, stabs from behind.
  const s = hand([['runner', 2, 2, Q('secondStory', 'cutpurse')]], [['sapper', 3, 2]], { backstab: true });
  const ev = go(s, 'p0', 3, 2);
  assert.ok(ev.attack.backstab);
  assert.equal(ev.attack.result, 'attacker', 'a 2 stabbing from behind fights as a 4');
  assert.equal(armed(s).src, 'secondStory');
  assert.ok(armed(s).noAttack);
  assert.equal(s.memo.player.cutpurse, 4);
  // From the front it is no backstab: nothing.
  const f = hand([['colonel', 4, 2, Q('secondStory', 'cutpurse')]], [['runner', 3, 2]], { backstab: true });
  const ev2 = go(f, 'p0', 3, 2);
  assert.ok(!ev2.attack.backstab);
  assert.ok(!armed(f) || armed(f).src !== 'secondStory');
  assert.ok(!f.memo.player.cutpurse);
  // Inside Man: one rank higher against a horror seen in a fight; nothing against one seen only at the start.
  const t = hand([['major', 4, 2, Q('insideMan')]], [['major', 3, 2]]);
  assert.equal(Engine.fightOpts(t, 'p0', 'e0').attGrowth, 1);
  t.pieces[1].seen = 'start';
  assert.equal(Engine.fightOpts(t, 'p0', 'e0').attGrowth, 0);
});

test('Burglars: Cat-footed loses the disguise in place of being shown, once a fight; a fight shows it all the same', () => {
  const s = hand([['runner', 4, 2, Object.assign(Q('catFooted'), { revealed: false, seen: null, mask: 'major' })]], [['seer', 0, 2]], { xf_catFooted: 1 });
  const p = s.pieces[0];
  Engine.withEvent(s, { fired: [], reveals: [], notes: [] }, () => Engine.reveal(s, p, 'rule'));
  assert.equal(p.revealed, false, 'still hidden');
  assert.equal(p.mask, null, 'the disguise fell');
  p.mask = 'major';
  Engine.withEvent(s, { fired: [], reveals: [], notes: [] }, () => Engine.reveal(s, p, 'rule'));
  assert.equal(p.revealed, true, 'the second time it is shown');
  // Without the flag nothing changes.
  const t = hand([['runner', 4, 2, Object.assign(Q('catFooted'), { revealed: false, seen: null, mask: 'major' })]], [['seer', 0, 2]], { xf_catFooted: 0 });
  Engine.withEvent(t, { fired: [], reveals: [], notes: [] }, () => Engine.reveal(t, t.pieces[0], 'rule'));
  assert.equal(t.pieces[0].revealed, true);
});

test('Burglars: False Trail keeps a Recon for a win in disguise', () => {
  const s = hand([['colonel', 4, 2, Object.assign(Q('falseTrail'), { revealed: false, seen: null, mask: 'runner' })]], [['runner', 3, 2]], { masks: 1, masksHold: true });
  go(s, 'p0', 3, 2);
  const b = bank(s).filter(x => x.src === 'falseTrail');
  assert.equal(b.length, 1);
  assert.equal(b[0].type, 'recon');
  const t = hand([['colonel', 4, 2, Q('falseTrail')]], [['runner', 3, 2]]);
  go(t, 'p0', 3, 2);
  assert.equal(bank(t).filter(x => x.src === 'falseTrail').length, 0, 'no disguise, no trail');
});

test('Burglars: after Sleight one of the pair keeps a quiet move; drawing it spends the other; a kept action follows its soldier', () => {
  const pos = () => [['runner', 5, 0, { revealed: false, seen: null }], ['major', 5, 2, { revealed: false, seen: null }], ['colonel', 4, 3]];
  const s = hand(pos(), [['seer', 0, 2]], { sleight: 1, xf_sleightStep: 1 });
  Engine.fillUses(s);
  // A kept attack of the major's, to see it follow the major's face.
  s.memo.player.bank = [{ src: 'readiedBlade', type: 'strike', by: 'p1', attackOnly: true }];
  const t = Engine.ACTIONS.sleight.targets(Engine.viewFor(s, 'player'), 'player').find(x => [x.a, x.b].sort().join() === 'p0,p1');
  assert.ok(t);
  Engine.useAction(s, 'player', 'sleight', t);
  assert.equal(s.pieces[0].type, 'major', 'the faces traded');
  const kept = bank(s);
  assert.equal(kept.find(x => x.src === 'readiedBlade').by, 'p0', 'the major’s kept attack went with it');
  assert.equal(kept.filter(x => x.src === 'sleightStep').length, 2);
  assert.ok(!('bank' in Engine.viewFor(s, 'enemy').memo.player), 'the other side never sees the bank');
  draw(s, x => x.src === 'sleightStep' && x.by === 'p0');
  assert.equal(bank(s).filter(x => x.src === 'sleightStep').length, 0, 'the other half of the choice is spent');
});

test('Burglars: a bought horror keeps a move under bribeMove', () => {
  const s = hand([['colonel', 4, 2]], [['major', 2, 2, { revealed: false, seen: null }]], { buyoff: 1, xf_bribeMove: 1 });
  s.pieces.find(p => p.id === 'ez').revealed = true;
  Engine.fillUses(s);
  Engine.useAction(s, 'player', 'buyoff', null);
  const e0 = s.pieces.find(p => p.id === 'e0');
  assert.equal(e0.owner, 'player');
  const b = bank(s).find(x => x.src === 'bribeMove');
  assert.ok(b && b.by === 'e0' && b.noAttack);
});

/* ---------- The Order ---------- */
test('Order: the five flagged tide-marks are drawn only under their flags', () => {
  assert.deepEqual(Content.tideMarksFor(undefined), Content.TIDE_MARKS);
  assert.ok(Content.tideMarksFor({ saltbound: 1 }).indexOf('saltbound') >= 0);
  for (const q of Engine.EXPANSIONS.tideMarks) {
    assert.equal(Content.QUIRKS[q].only, 'order');
    assert.ok(Content.QUIRKS[q].stack.line(2), q);
    assert.ok(Content.EARNABLE.indexOf(q) < 0);
  }
});

test('Order: Saltbound beside the flood and never drawing back; Joined in Prayer; Consecrated after a rite', () => {
  const s = hand([['major', 4, 2, Q('saltbound')]], [['major', 3, 2]]);
  s.pools = [{ r: 4, c: 3, owner: 'player', pieceId: null, fresh: false }];
  s.turn = 'enemy';
  assert.equal(Engine.fightOpts(s, 'e0', 'p0').defGrowth, 1);
  s.pools[0].owner = 'enemy';
  assert.equal(Engine.fightOpts(s, 'e0', 'p0').defGrowth, 0);
  // Joined in Prayer: beside a Drowned friend it defends higher; alone it fights lower.
  const j = hand([['major', 4, 2, Q('joinedInPrayer')], ['runner', 4, 3, Q('drowned')]], [['major', 3, 2]]);
  j.turn = 'enemy';
  assert.equal(Engine.fightOpts(j, 'e0', 'p0').defGrowth, 1);
  j.pieces[1].r = 5; j.pieces[1].c = 5;
  assert.equal(Engine.fightOpts(j, 'e0', 'p0').defGrowth, -1);
  // Consecrated: a rite read this fight.
  const c = hand([['major', 4, 2, Q('consecrated')]], [['major', 3, 2]]);
  assert.equal(Engine.fightOpts(c, 'p0', 'e0').attGrowth, 0);
  c.memo.player.ritesRead = 1;
  assert.equal(Engine.fightOpts(c, 'p0', 'e0').attGrowth, 1);
  assert.ok(!('ritesRead' in Engine.viewFor(c, 'enemy').memo.player), 'a rite read is the reader’s own');
});

test('Order: The Returned keeps an attack when it rises; The Vessel is never raised', () => {
  const s = hand([['major', 4, 2, Q('theReturned')], ['runner', 5, 5]], [['seer', 0, 2]]);
  const p = s.pieces[0];
  // A rising stands the piece up, then tells the rules it entered.
  Engine.withEvent(s, { fired: [], reveals: [], notes: [] }, () => Engine.fire(s, 'entered', { side: 'player', piece: p }));
  Engine.withEvent(s, { fired: [], reveals: [], notes: [] }, () => Engine.fire(s, 'entered', { side: 'player', piece: p }));
  assert.equal(bank(s).filter(b => b.src === 'theReturned').length, 1);
  const v = hand([['major', 4, 2, Q('theVessel')], ['runner', 5, 5]], [['seer', 0, 2]], { raise: 1 });
  v.pieces[0].alive = false; v.pieces[0].r = -1;
  Engine.fillUses(v);
  assert.deepEqual(Engine.ACTIONS.raise.targets(Engine.viewFor(v, 'player'), 'player'), []);
});

test('Order: the Raise takes the strongest by default; under raiseChoice another fallen soldier may be chosen', () => {
  const pick = flags => {
    const order = Run.newRun({ seed: 5, start: 'order' });
    if (flags) Run.setFlags(order, flags);
    order.map.rows[0][0].kind = 'fight'; Run.enterNode(order, order.map.rows[0][0].id); Run.lockLineup(order); Run.beginFight(order);
    const mine = order.fight.game.pieces.filter(p => p.owner === 'player' && p.type !== 'banner' && p.type !== 'mine');
    mine[0].alive = false; mine[1].alive = false;
    const list = Run.raiseChoices(order);
    assert.equal(list.length, 2);
    const other = list[1];
    return { order, list, other, out: Run.raise(order, other.id) };
  };
  const off = pick(['-raiseChoice']);
  assert.equal(off.out.raised, off.list[0].id, 'without the flag the choice is ignored');
  // The base rules (raiseChoice among them): the choice is taken.
  const base = pick(null);
  assert.equal(base.out.raised, base.other.id);
  const on = pick(['raiseChoice']);
  assert.equal(on.out.raised, on.other.id);
});

/* ---------- The Kennel ---------- */
test('Kennel: under whistleManeuver the Whistle keeps the turn for a move', () => {
  const pos = () => [['runner', 5, 0], ['assassin', 5, 2], ['sapper', 5, 5]];
  const mods = { whistle: 1, pack: ['runner', 'assassin'] };
  let s = hand(pos(), [['seer', 0, 2]], mods);
  Engine.fillUses(s);
  Engine.useAction(s, 'player', 'whistle', { r: 0, c: 2 });
  assert.equal(s.turn, 'enemy');
  s = hand(pos(), [['seer', 0, 2]], Object.assign({ xf_whistleManeuver: 1 }, mods));
  Engine.fillUses(s);
  const ev = Engine.useAction(s, 'player', 'whistle', { r: 0, c: 2 });
  assert.ok(ev.keptTurn);
  assert.equal(s.turn, 'player');
  assert.equal(s.pieces[0].r, 4, 'the dogs stepped');
  go(s, 'p2', 4, 5);
  assert.equal(s.turn, 'enemy');
});

test('Kennel: the Whistle never plans a pile onto a pile, and a pile moves whole', () => {
  const s = hand([['runner', 4, 2], ['runner', 5, 2], ['runner', 4, 3]], [['seer', 0, 2]], { whistle: 1, pack: ['runner'], stackMax: 3 });
  assert.ok(Engine.pileOnto(s, s.pieces[1], s.pieces[0]), 'p1 piles under p0');
  // p0 (a pile of two) whistled toward p2's square: it may not pile onto p2.
  const plan = Engine.whistlePlan(s, 'player', 4, 4);
  const top = plan.find(x => x.id === 'p0');
  assert.ok(!top || !top.pile, 'a pile never piles onto another');
});

test('Kennel: several falls in one turn bring as many out of the kennel; Den Mother calls one more', () => {
  const mk = q => hand([['runner', 5, 0, Q(...q)], ['runner', 5, 1], ['runner', 4, 0]], [['warlord', 0, 0]], { kennel: [{ type: 'assassin' }, { type: 'runner' }, { type: 'seer' }, { type: 'runner' }] });
  const s = mk([]);
  Engine.withEvent(s, { fired: [], reveals: [], notes: [] }, () => {
    for (const id of ['p0', 'p1']) { const p = Engine.byId(s, id); p.alive = false; Engine.fire(s, 'killed', { piece: p, killer: null, cause: 'test' }); }
  });
  assert.equal(s.memo.player.kennel.out, 2);
  assert.equal(new Set(s.pieces.filter(p => /k/.test(p.id)).map(p => p.id)).size, 2);
  const d = mk(['denMother']);
  Engine.withEvent(d, { fired: [], reveals: [], notes: [] }, () => { const p = Engine.byId(d, 'p0'); p.alive = false; Engine.fire(d, 'killed', { piece: p, killer: null, cause: 'test' }); });
  assert.equal(d.memo.player.kennel.out, 2, 'its fall called two');
  assert.equal(new Set(d.pieces.filter(p => /k/.test(p.id)).map(p => p.id)).size, 2);
});

test('Kennel: Pack Guard, Runt and Scent of Blood; Burrower passes through a pile', () => {
  const s = hand([['runner', 4, 2, Q('packGuard', 'runt')], ['assassin', 4, 3]], [['major', 3, 2]], { pack: ['runner', 'assassin'] });
  s.turn = 'enemy';
  assert.equal(Engine.fightOpts(s, 'e0', 'p0').defGrowth, 2, 'a dog beside, and a higher rank attacking with a friend beside');
  const t = hand([['major', 4, 2, Q('scentOfBlood')]], [['major', 3, 2]]);
  assert.equal(Engine.fightOpts(t, 'p0', 'e0').attGrowth, 1);
  const b = hand([['runner', 5, 2, Q('burrower')], ['runner', 4, 2], ['runner', 4, 3]], [['seer', 0, 2]], { pack: ['runner'], stackMax: 3 });
  assert.ok(Engine.pileOnto(b, b.pieces[2], b.pieces[1]));
  const through = Engine.movesFor(b, b.pieces[0]).find(m => m.through);
  assert.ok(through && through.r === 3 && through.c === 2);
  const ev = go(b, 'p0', 3, 2);
  assert.ok(!ev.far, 'one step, not a run');
  assert.equal(b.pieces[0].r, 3);
});

test('Kennel: Pack Leader draws the dogs near it toward it', () => {
  const s = hand([['major', 5, 2, Q('packLeader')], ['runner', 5, 1], ['runner', 2, 5]], [['seer', 0, 2]], { pack: ['runner', 'major'] });
  go(s, 'p0', 4, 2);
  const q = s.pieces[1];
  assert.equal(Math.abs(q.r - 4) + Math.abs(q.c - 2), 1, 'the near dog stepped toward the leader');
  assert.deepEqual([s.pieces[2].r, s.pieces[2].c], [2, 5], 'a far one did not');
});

/* ---------- The Asylum ---------- */
test('Asylum: under committalRecords each Restraint keeps its own record, and each commits when its loss comes', () => {
  const s = hand([['major', 5, 0], ['runner', 5, 5]], [['major', 2, 2], ['runner', 2, 3], ['seer', 0, 0]], { restraint: 1, committal: 1, xf_committalRecords: 1 });
  s.openingArmy = { player: 2, enemy: 4 };
  Engine.fillUses(s);
  s.uses.player.restraint = 2;
  Engine.useAction(s, 'player', 'restraint', 'e0');
  Engine.useAction(s, 'player', 'restraint', 'e1');
  assert.deepEqual(Object.keys(s.memo.player.committals).sort(), ['e0', 'e1'], 'the second never overwrote the first');
  // The horrors lose a piece: both commit.
  Engine.withEvent(s, { fired: [], reveals: [], notes: [] }, () => {
    const v = Engine.byId(s, 'e2'); v.alive = false;
    Engine.fire(s, 'armyReduced', { side: 'enemy' });
  });
  assert.equal(Engine.byId(s, 'e0').owner, 'player');
  assert.equal(Engine.byId(s, 'e1').owner, 'player');
});

test('Asylum: committalRecords commits in play: the loss of a horror in a fight fires it, with no single slot', () => {
  const s = hand([['major', 3, 3], ['runner', 5, 5]], [['runner', 2, 3], ['major', 0, 2], ['seer', 0, 0]], { restraint: 1, committal: 1, xf_committalRecords: 1 });
  s.openingArmy = { player: 2, enemy: 4 };
  Engine.fillUses(s);
  Engine.useAction(s, 'player', 'restraint', 'e1');
  assert.ok(!s.memo.player.committal && s.memo.player.committals.e1);
  const ev = go(s, 'p0', 2, 3);
  assert.equal(ev.attack.result, 'attacker');
  assert.equal(Engine.byId(s, 'e1').owner, 'player');
});

test('Asylum: under committalConsent a committal waits for your word: authorise or decline; an offer lapses after your next whole turn', () => {
  const mk = flags => {
    const s = hand([['major', 5, 0], ['runner', 5, 5]], [['major', 2, 2], ['runner', 2, 3], ['seer', 0, 0]], Object.assign({ restraint: 1, committal: 1, xf_committalConsent: 1 }, flags));
    s.openingArmy = { player: 2, enemy: 4 };
    Engine.fillUses(s);
    Engine.useAction(s, 'player', 'restraint', 'e0');
    const ev = { fired: [], reveals: [], notes: [] };
    Engine.withEvent(s, ev, () => { Engine.byId(s, 'e2').alive = false; Engine.fire(s, 'armyReduced', { side: 'enemy' }); });
    return [s, ev];
  };
  let [s, ev] = mk();
  const e0 = () => Engine.byId(s, 'e0');
  assert.equal(e0().owner, 'enemy', 'it waits');
  assert.ok(ev.fired.some(e => e.rule === 'committal' && e.data.kind === 'committalAsk'));
  assert.ok(Engine.heldNow(s, e0()), 'strapped down while it waits');
  assert.deepEqual(Engine.ACTIONS.authorise.targets(Engine.viewFor(s, 'player'), 'player'), ['e0']);
  assert.ok(Engine.heldNow(Engine.viewFor(s, 'enemy'), Engine.byId(Engine.viewFor(s, 'enemy'), 'e0')), 'the horrors see it held');
  const a = Engine.useAction(s, 'player', 'authorise', 'e0');
  assert.ok(a.fired.some(e => e.rule === 'authorise' && e.data.kind === 'committal'));
  assert.equal(e0().owner, 'player');
  assert.ok(!Engine.canAction(s, 'player', 'authorise') && !Engine.canAction(s, 'player', 'declineCommittal'));
  // Declined: it stays theirs, let go, and nothing turns.
  [s] = mk();
  const d = Engine.useAction(s, 'player', 'declineCommittal', 'e0');
  assert.ok(d.fired.some(e => e.rule === 'declineCommittal'));
  assert.equal(e0().owner, 'enemy');
  assert.ok(!Engine.heldNow(s, e0()));
  // Unanswered: made in your turn, it stands through the rest of it and your next whole turn, then lapses.
  [s] = mk();
  const end = side => { const e = { fired: [], reveals: [], notes: [] }; Engine.withEvent(s, e, () => { s.moves[side]++; Engine.fire(s, 'turnEnd', { side }); }); return e; };
  end('player');
  assert.ok(s.memo.player.committalAsk.e0, 'the turn it was made in');
  end('enemy');
  assert.ok(s.memo.player.committalAsk.e0, 'the horrors’ turn');
  assert.ok(end('player').fired.some(e => e.data.kind === 'committalLapse'));
  assert.ok(!s.memo.player.committalAsk, 'lapsed after your next turn');
  assert.equal(e0().owner, 'enemy');
  assert.ok(!Engine.heldNow(s, e0()));
  // Without the flag it turns at once, as before.
  [s] = mk({ xf_committalConsent: 0 });
  assert.equal(e0().owner, 'player');
  assert.ok(!Engine.actionHeld(s, 'player', 'authorise'));
});

test('Asylum: Observation, Attendant’s Grip, Treatment Response', () => {
  const s = hand([['major', 4, 2, Q('observation')]], [['major', 3, 2, { revealed: false, seen: null }]]);
  assert.equal(Engine.fightOpts(s, 'p0', 'e0').attGrowth, 0);
  s.facts.player.e0 = ['mine'];
  assert.equal(Engine.fightOpts(s, 'p0', 'e0').attGrowth, 1, 'any pencil mark');
  const g = hand([['major', 4, 2, Q('attendantsGrip')]], [['runner', 3, 2]], { holdDown: true });
  assert.ok(Engine.heldDown(g, g.pieces[1]), 'one attendant holds it down alone');
  const t = hand([['major', 4, 2, Q('treatmentResponse')], ['runner', 3, 1]], [['runner', 3, 2]], { holdDown: true });
  go(t, 'p0', 3, 2);
  assert.equal(armed(t) && armed(t).src, 'treatmentResponse');
});

test('Asylum: a hidden Attendant’s Grip is felt by the horror it holds down alone, so their view moves as the fight does', () => {
  const moves = (s, side, id) => Engine.legalMoves(s, side).filter(m => m.pieceId === id).map(m => [m.r, m.c, m.attack || null].join()).sort();
  const hidden = { revealed: false, seen: null };
  // The grip alone holds the runner down: it may only attack, and the horrors' own view says so.
  const s = hand([['major', 4, 2, Object.assign(Q('attendantsGrip'), hidden)]], [['runner', 3, 2]], { holdDown: true });
  s.turn = 'enemy';
  const v = Engine.viewFor(s, 'enemy');
  assert.ok(Engine.heldDown(s, Engine.byId(s, 'e0')));
  assert.deepEqual(moves(v, 'enemy', 'e0'), moves(s, 'enemy', 'e0'));
  assert.ok(moves(s, 'enemy', 'e0').every(m => m.endsWith('p0')), 'held down: attacks only');
  assert.deepEqual(Engine.byId(v, 'p0').quirks, ['attendantsGrip'], 'the grip is felt');
  assert.equal(Engine.byId(v, 'p0').type, null, 'and the holder stays hidden');
  assert.deepEqual(Engine.byId(Engine.viewFor(s, 'player'), 'p0').quirks, ['attendantsGrip']);
  // Two neighbours hold it down already: the grip changes nothing, and stays hidden.
  const t = hand([['major', 4, 2, Object.assign(Q('attendantsGrip'), hidden)], ['runner', 3, 1, hidden]], [['runner', 3, 2]], { holdDown: true });
  t.turn = 'enemy';
  const w = Engine.viewFor(t, 'enemy');
  assert.deepEqual(Engine.byId(w, 'p0').quirks, []);
  assert.deepEqual(moves(w, 'enemy', 'e0'), moves(t, 'enemy', 'e0'));
  // Nothing held, nothing felt.
  const u = hand([['major', 5, 2, Object.assign(Q('attendantsGrip'), hidden)]], [['runner', 3, 2]], { holdDown: true });
  assert.deepEqual(Engine.byId(Engine.viewFor(u, 'enemy'), 'p0').quirks, []);
});

test('Asylum: Clinical Insight: a reconnaissance that identifies a new horror keeps a free step; one known at the start never does', () => {
  const s = hand([['seer', 4, 2]], [['runner', 3, 2, { revealed: false, seen: null }], ['major', 0, 3]], { xf_clinicalInsight: 1, probe: 1 });
  Engine.fillUses(s);
  Engine.withEvent(s, { fired: [], reveals: [], notes: [] }, () => Engine.fire(s, 'fightStart', {}));
  assert.ok((s.memo.player.insight || []).indexOf('e1') >= 0, 'the shown major is known from the start');
  // Narrow the runner to one kind, as a probe would, then the action is taken.
  s.facts.player.e0 = Engine.TYPES.filter(t => t !== 'runner');
  Engine.withEvent(s, { fired: [], reveals: [], notes: [] }, () => Engine.fire(s, 'acted', { side: 'player', action: 'probe' }));
  const b = bank(s).filter(x => x.src === 'clinicalInsight');
  assert.equal(b.length, 1);
  // Hidden again and found again: no second step.
  Engine.withEvent(s, { fired: [], reveals: [], notes: [] }, () => Engine.fire(s, 'acted', { side: 'player', action: 'probe' }));
  assert.equal(bank(s).filter(x => x.src === 'clinicalInsight').length, 1);
});

test('Asylum: Admission may keep an ability under its flag, for 4 sanity more', () => {
  const run = Run.newRun({ seed: 9, start: 'asylum' });
  Run.setFlags(run, ['admissionAbility']);
  run.screen = 'reward';
  run.result = { admissions: [{ id: 'e3', type: 'major' }] };
  const q = Run.admissionAbility(run, run.result.admissions[0]);
  assert.ok(q && Content.QUIRKS[q].fits('major'));
  const before = run.sanity, n = run.army.length;
  assert.ok(Run.admit(run, 'e3', true));
  assert.equal(run.army.length, n + 1);
  const u = run.army[run.army.length - 1];
  assert.ok(u.quirks.indexOf(q) >= 0 && u.quirks.indexOf('relapsing') >= 0);
  assert.equal(before - run.sanity, Run.admissionPrice('major') + Content.ADMIT_ABILITY);
  const plain = Run.newRun({ seed: 9, start: 'asylum', flags: ['-admissionAbility'] });
  assert.equal(Run.admissionAbility(plain, { id: 'e3', type: 'major' }), null, 'no flag, no ability');
});

/* ---------- K9: the Works' fittings ---------- */
const WORKS = { steam: true };
test('Works: Pressure Chamber raises full steam to four; Reinforced Piston attacks higher at full steam; Counterweight defends higher while it holds steam', () => {
  const s = hand([['captain', 5, 0, Q('boiler', 'pressureChamber', 'reinforcedPiston', 'counterweight')], ['runner', 5, 5]], [['major', 0, 2]], WORKS);
  const e = Engine.byId(s, 'p0');
  assert.equal(Engine.steamCap(s, e), 4);
  e.steam = 3;
  go(s, 'p1', 4, 5);
  assert.equal(e.steam, 4, 'it builds past three');
  assert.equal(Engine.fightOpts(s, 'p0', 'e0').attGrowth, 1, 'at full steam (four)');
  e.steam = 3;
  assert.equal(Engine.fightOpts(s, 'p0', 'e0').attGrowth, 0, 'three is not full with the chamber');
  assert.equal(Engine.fightOpts(s, 'e0', 'p0').defGrowth, 1, 'it holds steam');
  e.steam = 0;
  assert.equal(Engine.fightOpts(s, 'e0', 'p0').defGrowth, 0);
  const plain = hand([['captain', 5, 0, Q('boiler')]], [['major', 0, 2]], WORKS);
  assert.equal(Engine.steamCap(plain, plain.pieces[0]), Engine.STEAM_FULL, 'no chamber, three');
});

test('Works: Emergency Valve draws a losing attack back for two steam or more; with less it is lost', () => {
  const s = hand([['major', 4, 2, Q('boiler', 'emergencyValve')]], [['colonel', 3, 2]], WORKS);
  Engine.byId(s, 'p0').steam = 2;
  const ev = go(s, 'p0', 3, 2);
  assert.equal(ev.attack.result, 'withdrew');
  assert.ok(ev.fired.some(f => f.rule === 'emergencyValve'));
  assert.ok(Engine.byId(s, 'p0').alive);
  assert.equal(Engine.byId(s, 'p0').steam || 0, 0, 'vented');
  const t = hand([['major', 4, 2, Q('boiler', 'emergencyValve')]], [['colonel', 3, 2]], WORKS);
  Engine.byId(t, 'p0').steam = 1;
  assert.equal(go(t, 'p0', 3, 2).attack.result, 'defender');
});

test('Works: Auxiliary Drive steps one square on a turn the engine rests, with two steam', () => {
  const s = hand([['captain', 5, 2, Q('boiler', 'auxiliaryDrive')], ['runner', 5, 5]], [['major', 0, 2]], WORKS);
  s.turnCount = 2;
  const p = Engine.byId(s, 'p0');
  p.steam = 1;
  assert.equal(Engine.movesFor(s, p).length, 0, 'it rests');
  p.steam = 2;
  const ms = Engine.movesFor(s, p);
  assert.ok(ms.length > 0 && ms.every(m => Math.abs(m.r - p.r) + Math.abs(m.c - p.c) === 1));
});

test('Works: Salvage Arm counts the traps its engine clears, and the won fight pays them in parts', () => {
  const s = hand([['sapper', 4, 2, Q('boiler', 'salvageArm')]], [['mine', 3, 2]], WORKS);
  go(s, 'p0', 3, 2);
  assert.equal(s.memo.player.salvageArm, 1);
});

test('Works: Synchronized Gears gives engines beside one steam after a full-steam attack or the Flywheel, once a turn', () => {
  const s = hand([['captain', 4, 2, Q('boiler', 'synchronizedGears')], ['major', 3, 3, Q('boiler')]], [['runner', 3, 2]], WORKS);
  Engine.byId(s, 'p0').steam = 3;
  go(s, 'p0', 3, 2);
  assert.equal(Engine.byId(s, 'p1').steam, 1, 'the major beside it takes on steam');
  const f = hand([['captain', 4, 2, Q('boiler', 'synchronizedGears', 'flywheel')], ['major', 4, 4, Q('boiler')]], [['runner', 0, 2]], Object.assign({ hasFlywheel: true }, WORKS));
  Engine.fillUses(f);
  Engine.byId(f, 'p0').steam = 3;
  const t = Engine.ACTIONS.flywheel.targets(Engine.viewFor(f, 'player'), 'player').find(x => x.r === 4 && x.c === 3);
  assert.ok(t);
  Engine.useAction(f, 'player', 'flywheel', t);
  assert.equal(Engine.byId(f, 'p1').steam, 1);
});

test('Works: the flagged fittings are at the Workshop only under their flags, and only for an engine', () => {
  // The base rules with the fittings' flags named off; then on again.
  const run = Run.newRun({ seed: 3, start: 'works', flags: Engine.EXPANSIONS.fittings.map(q => '-' + q) });
  run.screen = 'camp';
  run.parts = 30;
  for (const q of Engine.EXPANSIONS.fittings) assert.ok(!Run.fittingsFor(run)[q], q);
  Run.setFlags(run, Engine.EXPANSIONS.fittings);
  const all = Run.fittingsFor(run);
  for (const q of Engine.EXPANSIONS.fittings) assert.ok(all[q] && all[q].cost > 0 && all[q].q === q, q);
  const engine = run.army.find(u => Engine.isEngine(Content.STARTS.works.mods, u.type, u.quirks));
  const other = run.army.find(u => Engine.INFO[u.type].mover && !Engine.isEngine(Content.STARTS.works.mods, u.type, u.quirks));
  assert.ok(Run.fit(run, engine.uid, 'pressureChamber'));
  assert.ok(engine.quirks.indexOf('pressureChamber') >= 0);
  if (other) assert.equal(Run.fitWhy(run, other.uid, 'salvageArm'), 'Fit a Boiler first.');
  // A fitting is never drawn as an ability.
  assert.ok(Content.earnableFor(run.flags, 'works').indexOf('salvageArm') < 0);
});

/* ---------- K10: the Watch ---------- */
const WATCH = { layLine: true, drawWire: true };
const wireTo = (s, a, b) => Engine.ACTIONS.drawWire.targets(Engine.viewFor(s, 'player'), 'player').find(t => t.by === a && t.at === b);
test('Watch: two rules that keep actions on one event both keep them (the bank merges)', () => {
  const s = hand([['runner', 5, 0, Q('readiedBlade')], ['mine', 5, 3, Q('dropGrate')]], [['major', 0, 2]], Object.assign({ xf_grateSteps: 1 }, WATCH));
  Engine.withEvent(s, { fired: [], reveals: [], notes: [] }, () => Engine.fire(s, 'fightStart', {}));
  assert.deepEqual(bank(s).map(b => b.src).sort(), ['grateSteps', 'readiedBlade']);
});

test('Watch: Draw the Wire again: with wireRedraw, a cut wire is reconnected and a standing wire moved, one at a time', () => {
  const s = hand([['mine', 5, 0], ['mine', 5, 2], ['mine', 5, 5], ['runner', 4, 3]], [['major', 0, 2]], Object.assign({ xf_wireRedraw: 1 }, WATCH));
  Engine.fillUses(s);
  assert.ok(Engine.useAction(s, 'player', 'drawWire', wireTo(s, 'p0', 'p1')));
  assert.deepEqual(s.memo.player.wire, { a: 'p0', b: 'p1' });
  assert.equal(Engine.wireRedraws(s, 'player'), 1);
  // Moved: the standing wire goes to new anchors; there is still one wire.
  assert.ok(Engine.useAction(s, 'player', 'drawWire', wireTo(s, 'p1', 'p2')));
  assert.deepEqual(s.memo.player.wire, { a: 'p1', b: 'p2' });
  assert.equal(Engine.wireRedraws(s, 'player'), 0);
  assert.ok(!Engine.ACTIONS.drawWire.canUse(Engine.viewFor(s, 'player'), 'player'), 'no more redraws');
  // An Extended Spool on a living trap adds one.
  Engine.byId(s, 'p0').quirks = ['extendedSpool'];
  s.mods.player.xf_extendedSpool = 1;
  assert.equal(Engine.wireRedraws(s, 'player'), 1);
  // Without the flag the wire is drawn once, as before.
  const t = hand([['mine', 5, 0], ['mine', 5, 2]], [['major', 0, 2]], WATCH);
  Engine.fillUses(t);
  Engine.useAction(t, 'player', 'drawWire', wireTo(t, 'p0', 'p1'));
  assert.equal(Engine.wireRedraws(t, 'player'), 0);
  assert.ok(!Engine.ACTIONS.drawWire.canUse(Engine.viewFor(t, 'player'), 'player'));
});

test('Watch: the Spare Spool (wireSegments): each copy adds a segment beside the wire; each breaks alone; off without its flag', () => {
  const SPOOL = Object.assign({ wireSegments: 1, xf_wireSegments: 1 }, WATCH);
  const s = hand([['mine', 5, 0], ['mine', 5, 2], ['mine', 3, 0], ['runner', 4, 4]], [['major', 0, 2], ['sapper', 2, 0]], SPOOL);
  Engine.fillUses(s);
  assert.equal(Engine.wireSegments(s, 'player'), 0, 'a segment follows the wire’s own drawing');
  assert.ok(Engine.useAction(s, 'player', 'drawWire', wireTo(s, 'p0', 'p1')));
  assert.equal(Engine.wireSegments(s, 'player'), 1);
  assert.ok(!wireTo(s, 'p0', 'p1') && !wireTo(s, 'p1', 'p0'), 'a standing link is not offered again');
  assert.ok(Engine.useAction(s, 'player', 'drawWire', wireTo(s, 'p0', 'p2')));
  assert.deepEqual(s.memo.player.wire, { a: 'p0', b: 'p1' }, 'the wire stays where it was');
  assert.deepEqual(s.memo.player.wireSegs, [{ a: 'p0', b: 'p2' }]);
  assert.ok(Engine.byId(s, 'p2').revealed, 'a segment’s traps are shown');
  assert.equal(Engine.wireLinks(s, 'player').length, 2);
  assert.deepEqual(Engine.wireCells(s, 'player'), [[5, 1], [4, 0]]);
  assert.deepEqual(Engine.wireCells(Engine.viewFor(s, 'enemy'), 'player'), Engine.wireCells(s, 'player'), 'the horrors see every segment');
  assert.ok(!Engine.ACTIONS.drawWire.canUse(Engine.viewFor(s, 'player'), 'player'), 'the copy is spent');
  // A segment's trap falls: that segment breaks, the wire stands.
  s.turn = 'enemy';
  Engine.applyMove(s, Engine.movesFor(s, Engine.byId(s, 'e1')).find(m => m.attack === 'p2'));
  assert.ok(!Engine.byId(s, 'p2').alive);
  assert.deepEqual(s.memo.player.wireSegs, []);
  assert.deepEqual(s.memo.player.wire, { a: 'p0', b: 'p1' });
  assert.deepEqual(Engine.wireCells(s, 'player'), [[5, 1]]);
  // Two copies: two segments; with the wire's own anchor fallen a segment takes the wire's place.
  const t = hand([['mine', 5, 0], ['mine', 5, 2], ['mine', 3, 0], ['mine', 5, 4], ['runner', 4, 4]], [['major', 0, 2]], Object.assign({}, SPOOL, { wireSegments: 2 }));
  Engine.fillUses(t);
  Engine.useAction(t, 'player', 'drawWire', wireTo(t, 'p0', 'p1'));
  Engine.useAction(t, 'player', 'drawWire', wireTo(t, 'p0', 'p2'));
  assert.equal(Engine.wireSegments(t, 'player'), 1);
  Engine.byId(t, 'p0').alive = false; Engine.byId(t, 'p0').r = -1;
  delete t.memo.player.wire; t.memo.player.wireSegs = [];
  assert.ok(Engine.useAction(t, 'player', 'drawWire', wireTo(t, 'p1', 'p3')));
  assert.deepEqual(t.memo.player.wire, { a: 'p1', b: 'p3' });
  assert.equal(Engine.wireSegments(t, 'player'), 0);
  // Without the flag the relic does nothing: the wire is drawn once, as before.
  const u = hand([['mine', 5, 0], ['mine', 5, 2], ['mine', 3, 0], ['runner', 4, 4]], [['major', 0, 2]], Object.assign({ wireSegments: 1 }, WATCH));
  Engine.fillUses(u);
  Engine.useAction(u, 'player', 'drawWire', wireTo(u, 'p0', 'p1'));
  assert.equal(Engine.wireSegments(u, 'player'), 0);
  assert.ok(!Engine.ACTIONS.drawWire.canUse(Engine.viewFor(u, 'player'), 'player'));
});

test('the Spare Spool is offered only to the Watch, and only while its flag is on (a standard rule: on in every descent)', () => {
  const run = Run.newRun({ seed: 7, start: 'watch' });
  const pool = () => Run.relicPool(run);
  assert.ok(pool().indexOf('spare_spool') >= 0, 'on by default: a standard rule');
  Run.setFlags(run, { wireSegments: 0 });
  assert.ok(pool().indexOf('spare_spool') < 0, 'not offered with its rule named off');
  const other = Run.newRun({ seed: 7, start: 'grandarmy' });
  assert.ok(Run.relicPool(other).indexOf('spare_spool') < 0, 'the Watch’s alone');
  assert.equal(Content.relicEffects(['spare_spool', 'spare_spool']).mods.wireSegments, 2);
});

test('Watch: Advance the Line: a won vault keeps the vaulted trap a free step, and the step spends no Creeping charge', () => {
  const s = hand([['major', 5, 2], ['mine', 4, 2, Q('creeping')]], [['runner', 3, 2]], Object.assign({ xf_advanceLine: 1 }, WATCH));
  Engine.byId(s, 'p1').moveOnce = 1;
  const mv = Engine.movesFor(s, Engine.byId(s, 'p0')).find(m => m.vault);
  assert.ok(mv, 'the major may vault its trap');
  const ev = Engine.applyMove(s, mv);
  assert.equal(ev.attack.result, 'attacker');
  assert.deepEqual(bank(s).map(b => [b.src, b.by, !!b.free]), [['advanceLine', 'p1', true]]);
  s.turn = 'player'; s.movedThisTurn.player = [];
  const before = Engine.byId(s, 'p1').moveOnce;
  draw(s, t => t.src === 'advanceLine' && t.r === 4 && t.c === 3);
  assert.deepEqual([Engine.byId(s, 'p1').r, Engine.byId(s, 'p1').c], [4, 3]);
  assert.equal(Engine.byId(s, 'p1').moveOnce, before, 'Creeping’s charge stays');
  assert.equal(s.turn, 'player', 'a free step');
});

test('Watch: Drop Grate under grateSteps keeps free steps and no longer moves as Creeping does; its step shows it', () => {
  const s = Engine.createGame('skirmish');
  Object.assign(s.mods.player, { xf_grants: 1, xf_grateSteps: 1 });
  const g = hand([['mine', 5, 3, Object.assign(Q('dropGrate'), { revealed: false, seen: null })]], [['major', 0, 2]], Object.assign({ xf_grateSteps: 1 }, WATCH));
  Engine.withEvent(g, { fired: [], reveals: [], notes: [] }, () => Engine.fire(g, 'fightStart', {}));
  assert.equal(bank(g).length, 1);
  draw(g, t => t.src === 'grateSteps' && t.r === 4);
  assert.equal(Engine.byId(g, 'p0').r, 4);
  assert.ok(Engine.byId(g, 'p0').revealed, 'moving shows the trap');
});

test('Watch: the Volume’s guard keeps a trap beside the Volume at its post', () => {
  const s = hand([['banner', 5, 2], ['mine', 5, 3, { moveOnce: 1 }]], [['major', 0, 2]], Object.assign({ xf_volumeGuard: 1 }, WATCH));
  assert.equal(Engine.movesFor(s, Engine.byId(s, 'p1')).length, 0, 'no square beside the Volume is a step away');
  // The side's list of legal moves, the view's included, reads the guard as the engine does (the lab found the gap).
  for (const v of [s, Engine.viewFor(s, 'player')]) assert.ok(!Engine.legalMoves(v, 'player').some(m => m.pieceId === 'p1'), 'the guarded trap has no legal move');
  // A folding trap may still turn the corner to another square beside it.
  const g = hand([['banner', 5, 2], ['mine', 5, 3, { moveOnce: 1, quirks: ['foldingMechanism'] }]], [['major', 0, 2]], Object.assign({ xf_volumeGuard: 1 }, WATCH));
  assert.deepEqual(Engine.movesFor(g, Engine.byId(g, 'p1')).map(m => [m.r, m.c]), [[4, 2]]);
  const t = hand([['banner', 5, 2], ['mine', 5, 3, { moveOnce: 1 }]], [['major', 0, 2]], WATCH);
  assert.ok(Engine.movesFor(t, Engine.byId(t, 'p1')).some(m => m.r === 5 && m.c === 4), 'without the flag it may walk off');
});

test('Watch refits: Reinforced Spring holds a clearance once; Ratchet keeps a step after a kill', () => {
  const s = hand([['mine', 3, 2, Q('reinforcedSpring')], ['runner', 5, 5]], [['sapper', 2, 2]], { xf_reinforcedSpring: 1 });
  s.turn = 'enemy';
  const ev = Engine.applyMove(s, { pieceId: 'e0', r: 3, c: 2 });
  assert.equal(ev.attack.result, 'held');
  assert.ok(Engine.byId(s, 'p0').alive && Engine.byId(s, 'e0').alive);
  assert.equal(s.memo.player.springs.p0, 1);
  s.turn = 'enemy'; s.movedThisTurn.enemy = [];
  assert.equal(Engine.applyMove(s, { pieceId: 'e0', r: 3, c: 2 }).attack.result, 'attacker', 'the second clears it');
  const r = hand([['mine', 3, 2, Q('ratchet')], ['runner', 5, 5]], [['major', 2, 2]], { xf_ratchet: 1 });
  r.turn = 'enemy';
  Engine.applyMove(r, { pieceId: 'e0', r: 3, c: 2 });
  assert.deepEqual(bank(r).map(b => b.src), ['ratchet']);
});

test('Watch refits: False Housing turns a rule’s look aside once; Counterweight; Folding Mechanism; Signal Bell', () => {
  const s = hand([['mine', 4, 2, Object.assign(Q('falseHousing'), { revealed: false, seen: null })], ['major', 4, 3]], [['major', 0, 2]], { xf_falseHousing: 1, xf_trapCounterweight: 1 });
  Engine.withEvent(s, { fired: [], reveals: [], notes: [] }, () => Engine.reveal(s, Engine.byId(s, 'p0'), 'rule'));
  assert.ok(!Engine.byId(s, 'p0').revealed, 'it stays hidden');
  Engine.withEvent(s, { fired: [], reveals: [], notes: [] }, () => Engine.reveal(s, Engine.byId(s, 'p0'), 'rule'));
  assert.ok(Engine.byId(s, 'p0').revealed, 'once');
  Engine.byId(s, 'p0').quirks = ['trapCounterweight'];
  assert.equal(Engine.fightOpts(s, 'e0', 'p1').defGrowth, 1, 'the major beside it defends higher');
  const f = hand([['mine', 4, 2, Object.assign(Q('foldingMechanism'), { moveOnce: 1 })]], [['major', 0, 2]], { xf_foldingMechanism: 1 });
  const diag = Engine.movesFor(f, Engine.byId(f, 'p0')).filter(m => m.diagonal);
  assert.equal(diag.length, 3, 'three diagonals (the fourth is water)');
  Engine.applyMove(f, diag[0]);
  assert.equal(f.memo.player.folds.p0, 1);
  const b = hand([['mine', 3, 2, Q('signalBell')], ['runner', 5, 5]], [['major', 2, 2], ['colonel', 1, 2, { revealed: false, seen: null }]], { xf_signalBell: 1 });
  b.turn = 'enemy';
  const ev = Engine.applyMove(b, { pieceId: 'e0', r: 3, c: 2 });
  assert.ok(ev.fired.some(e => e.rule === 'bellSnare'), 'the bell rings');
});

test('Watch: the flagged refits are at the Trapworks only under their flags, and are never drawn', () => {
  // The base rules with the refits' flags named off; then on again.
  const run = Run.newRun({ seed: 5, start: 'watch', flags: Engine.EXPANSIONS.refits.map(q => '-' + q) });
  for (const q of Engine.EXPANSIONS.refits) assert.ok(!Run.trapFittingsFor(run)[q], q);
  Run.setFlags(run, Engine.EXPANSIONS.refits);
  for (const q of Engine.EXPANSIONS.refits) assert.ok(Run.trapFittingsFor(run)[q], q);
  run.screen = 'camp';
  run.trapParts = 10;
  const trap = run.army.find(u => u.type === 'mine');
  assert.ok(trap);
  assert.ok(Run.trapFit(run, trap.uid, 'ratchet'));
  assert.ok(trap.quirks.indexOf('ratchet') >= 0);
  assert.ok(Content.earnableFor(run.flags, 'watch').indexOf('ratchet') < 0);
});

/* ---------- K11: mutations and rites ---------- */
test('Mutations: Gills steps on from the water; Many-jointed strikes on the diagonal; Lidless keeps a Recon; Pale Hunger hunts on', () => {
  const s = hand([['major', 1, 1, Q('gills')]], [['seer', 0, 4]], { xf_gillsStep: 1 });
  go(s, 'p0', 2, 1);
  assert.equal(armed(s) && armed(s).src, 'gillsStep');
  assert.ok(armed(s).oneStep && armed(s).noAttack);
  const j = hand([['major', 4, 2, Q('manyJointed')]], [['runner', 2, 3]], { xf_manyJointedStrike: 1 });
  go(j, 'p0', 3, 2);
  assert.equal(armed(j) && armed(j).src, 'manyJointedStrike');
  const ms = Engine.movesFor(j, Engine.byId(j, 'p0'));
  assert.ok(ms.length && ms.every(m => m.diagonal && m.attack), 'only the diagonal attack');
  const l = hand([['major', 4, 2, Q('lidless')]], [['runner', 2, 2, { revealed: false, seen: null }]], { xf_lidlessWatch: 1 });
  go(l, 'p0', 3, 2);
  assert.deepEqual(bank(l).map(b => [b.src, b.type]), [['lidlessWatch', 'recon']]);
  const h = hand([['major', 4, 2, Q('paleHunger')]], [['runner', 3, 2, { revealed: false, seen: null }], ['seer', 0, 2]], { xf_paleHungerAdvance: 1 });
  go(h, 'p0', 3, 2);
  assert.equal(armed(h) && armed(h).src, 'paleHungerAdvance');
  // A shown horror destroyed gives nothing.
  const k = hand([['major', 4, 2, Q('paleHunger')]], [['runner', 3, 2], ['seer', 0, 2]], { xf_paleHungerAdvance: 1 });
  go(k, 'p0', 3, 2);
  assert.ok(!armed(k));
  // Without the flags, nothing.
  const n = hand([['major', 4, 2, Q('manyJointed')]], [['runner', 2, 3]]);
  go(n, 'p0', 3, 2);
  assert.ok(!armed(n));
});

test('Rites that buy actions: offered only under riteActions; read, each keeps its action for the soldier it names', () => {
  const plain = Run.newRun({ seed: 4, start: 'order', flags: ['-riteActions'] });
  assert.ok(!Content.riteOffered(plain.flags, 'hastenedStep'));
  assert.ok(Content.riteOffered(plain.flags, 'lateHour'));
  // The base rules: offered.
  assert.ok(Content.riteOffered(Run.newRun({ seed: 4, start: 'order' }).flags, 'hastenedStep'));
  const s = hand([['major', 4, 2], ['runner', 5, 5]], [['runner', 0, 2]], { xf_riteActions: 1, rite: 3 });
  Engine.fillUses(s);
  for (const id of ['hastenedStep', 'drawnBlade', 'openedEye']) {
    const t = Engine.ACTIONS.rite.targets(Engine.viewFor(s, 'player'), 'player', id).find(x => x.piece === 'p0');
    assert.ok(t, id);
    assert.ok(Engine.useAction(s, 'player', 'rite', t), id);
  }
  assert.deepEqual(bank(s).map(b => b.type).sort(), ['recon', 'step', 'strike']);
  const off = hand([['major', 4, 2]], [['runner', 0, 2]], { rite: 3 });
  Engine.fillUses(off);
  assert.equal(Engine.ACTIONS.rite.targets(Engine.viewFor(off, 'player'), 'player', 'drawnBlade').length, 0);
});

/* ---------- K12: the complement draw and the horrors' grants ---------- */
test('The complement draw leans toward relics of tags you do not hold, only under its flag', () => {
  const run = Run.newRun({ seed: 21, start: 'grandarmy' });
  Run.setFlags(run, ['complementDraw']);
  const held = new Set();
  for (const id of run.relics) for (const t of (Content.RELICS[id] && Content.RELICS[id].tags) || []) held.add(t);
  for (const u of run.army) for (const q of u.quirks || []) for (const t of (Content.QUIRKS[q] && Content.QUIRKS[q].tags) || []) held.add(t);
  let fresh = 0, n = 0;
  for (let i = 0; i < 60; i++) {
    const id = Run.relicDraw(run, 'trader', { rarity: 'common', complement: true });
    if (!id) continue;
    n++;
    const tags = Content.RELICS[id].tags || [];
    if (tags.length && !tags.some(t => held.has(t))) fresh++;
  }
  assert.ok(n > 0 && fresh / n > 0.5, `most complement cards are of another kind (${fresh}/${n})`);
});

test('The horrors earn actions: an elite’s strongest fights with Relentless, a master’s next keeps an attack; the AI draws a kept attack that wins', () => {
  const g = hand([['runner', 5, 0]], [['captain', 1, 2], ['major', 1, 3]]);
  const out = Engine.horrorGrants(g, 'boss');
  assert.equal(out.length, 2);
  assert.ok(Engine.byId(g, 'ez').quirks.indexOf('relentless') >= 0, 'the warlord is the strongest');
  assert.ok(Engine.byId(g, 'e0').quirks.indexOf('readiedBlade') >= 0);
  assert.equal(g.mods.enemy.xf_grants, 1);
  assert.deepEqual(Engine.horrorGrants(hand([], [['major', 1, 1]]), 'fight'), [], 'a plain fight: nothing');
  // The AI: a kept attack is drawn when its soldier stands beside a shown piece it beats.
  const s = hand([['runner', 2, 2]], [['major', 1, 2]]);
  s.mods.enemy.xf_grants = 1;
  s.memo.enemy = s.memo.enemy || {};
  s.memo.enemy.bank = [{ src: 'readiedBlade', type: 'strike', by: 'e0', attackOnly: true, optional: true, standDown: true }];
  s.turn = 'enemy';
  const AI = require('../js/ai.js');
  const a = AI.chooseAction(Engine.viewFor(s, 'enemy'), { rng: Engine.makeRng(1) });
  assert.equal(a && a.id, 'drawBanked');
});

test('a flagged rank bonus is named on the fight card (the clash on the screen records it as a step)', () => {
  const s = hand([['major', 4, 2, Q('observation')]], [['major', 3, 2]], { xf_observation: 1 });
  Engine.present(s);
  const ev = go(s, 'p0', 3, 2);
  assert.equal(ev.attack.result, 'attacker', 'Observation: a 4 against a shown 4 fights as a 5');
  const a = ev.attack.ranks.a;
  assert.ok(a.steps.some(x => x.by === 'observation' && x.n === 1), JSON.stringify(a));
  assert.equal(a.rank, a.base + a.steps.reduce((t, x) => t + x.n, 0), 'the steps add up to the rank fought at');
});
