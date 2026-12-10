'use strict';
/* The occult overhaul's Milestone 3 (docs/OCCULT_OVERHAUL.md section 5): the rest of the mutation catalogue (js/occult.js
 * and the engine's hooks), the mutation relics and the lore, and the interactions brief section 10 names. Built positions
 * on the 6x6 skirmish board (lakes at (2,1) (3,1) (2,4) (3,4)); the player's back row is row 5. No flag: every rule here
 * is the game's. */
const test = require('node:test');
const assert = require('node:assert/strict');
const Engine = require('../js/engine.js');
const C = require('../js/content.js');
const Run = require('../js/run.js');

function hand(player, enemy, mods) {
  const s = Engine.createGame('skirmish');
  s.pieces = [];
  const mk = (id, owner, [type, r, c, extra]) => Object.assign({ id, owner, type, r, c, alive: true, revealed: true, seen: 'fight', mask: null, moved: false, movedFar: false,
    far: 0, steps: 0, lastFrom: null, quirks: [], moveOnce: 0, kills: 0, unit: owner === 'player' ? 'u' + id : null }, extra || {});
  player.forEach((x, i) => s.pieces.push(mk('p' + i, 'player', x)));
  enemy.forEach((x, i) => s.pieces.push(mk('e' + i, 'enemy', x)));
  const free = [[0, 5], [0, 4], [1, 5], [0, 0]].find(([r, c]) => !s.pieces.some(p => p.r === r && p.c === c));
  s.pieces.push(mk('ez', 'enemy', ['warlord', free[0], free[1]]));
  s.phase = 'battle';
  s.turn = 'player';
  Object.assign(s.mods.player, { xf_grants: 1 }, mods || {});
  Engine.fillUses(s);
  return s;
}
const go = (s, id, r, c) => Engine.applyMove(s, { pieceId: id, r, c });
const armed = s => (s.extra.player && s.extra.player.armed) ? s.extra.player : null;
const bank = s => (s.memo.player && s.memo.player.bank) || [];
const Q = (...q) => ({ quirks: q });
const hidden = { revealed: false, seen: null };
const movesOf = (s, id) => Engine.movesFor(s, Engine.byId(s, id));
const fight = (s, a, d) => Engine.resolve(s, Engine.byId(s, a), Engine.byId(s, d));
const ICONS = (() => { const root = { FD: {} }; new Function('self', require('fs').readFileSync(require('path').join(__dirname, '../js/art-icons.js'), 'utf8').replace(/\}\)\(typeof self[^)]*\);\s*$/, '})(self);'))(root); return root.FD.SpriteData; })();
const NEW = ['borrowedSkin', 'echoFlesh', 'rootedFlesh', 'unseenMouth', 'impossibleAnatomy', 'borrowedLimbs', 'emptyFlesh', 'theDeathless', 'hollowCarapace', 'joinedFlesh'];
// The Flesh Catalogue merged into the Anatomist’s Notes and the Mindless Host was retired in the relic audit's part 5b.
const RELICS = ['anatomists_notes', 'black_anatomy', 'flesh_remembers', 'perfect_specimen'];
// The horrors' turn passes (a test's: the side's turn count has already moved as its own turn ended).
const endTurn = s => { s.turn = 'player'; s.extra.player = null; };
const started = s => { s.phase = 'deploy'; Engine.startBattle(s); s.phase = 'battle'; return s; };

function runWith(quirks, sanity, enemy, more) {
  const run = Run.newRun({ seed: 7, start: 'grandarmy' });
  run.newFloor = false;
  const node = Run.availableNodes(run).map(id => Run.nodeById(run, id)).find(n => n.kind === 'fight') || Run.nodeById(run, Run.availableNodes(run)[0]);
  run.map.rows.forEach(r => r.forEach(n => { if (n.id === node.id) n.kind = 'fight'; }));
  Run.enterNode(run, node.id);
  Run.lockLineup(run);
  Run.beginFight(run);
  const s = hand([['major', 4, 2, Q(...quirks)]].concat(more || []), enemy || [['runner', 3, 2], ['sapper', 2, 2], ['seer', 0, 2]]);
  s.pieces[0].unit = run.army.find(u => u.type === 'major').uid;
  run.fight.game = s;
  run.sanity = sanity; run.maxSanity = 40;
  return run;
}

test('the ten mutations of Milestone 3: printed, priced, a pixel icon each, one copy only, and flesh alone', () => {
  for (const id of NEW) {
    const m = C.MUTATIONS[id];
    assert.ok(m && m.name && m.text && m.price >= 10, id);
    assert.ok(m.flesh, id + ' is a change of the flesh');
    assert.equal(m.stack.kind, 'custom'); assert.equal(m.stack.max, 1);
    assert.ok(C.QUIRKS[id] && C.QUIRKS[id].only === 'mutation');
    assert.ok(Engine.MUTATION_IDS.includes(id));
    assert.ok(ICONS[m.icon] && ICONS[m.icon].rows.length === 12 && ICONS[m.icon].rows.every(r => r.length === 12), id + ' has its 12x12 icon');
  }
  const icons = Object.values(C.MUTATIONS).map(m => m.icon);
  assert.equal(new Set(icons).size, icons.length, 'an icon of its own each');
  // Impossible Anatomy is for the higher ranks the strikes reach (4 and up); what excludes what is printed both ways.
  assert.ok(!C.mutationFits('impossibleAnatomy', 'runner', 'grandarmy', []));
  assert.ok(C.mutationFits('impossibleAnatomy', 'major', 'grandarmy', []));
  for (const [a, b] of [['borrowedSkin', 'emptyFlesh'], ['rootedFlesh', 'borrowedLimbs'], ['rootedFlesh', 'predatoryLimbs']]) {
    assert.ok(!C.mutationFits(a, 'major', 'grandarmy', [b]), a + ' with ' + b);
    assert.ok(!C.mutationFits(b, 'major', 'grandarmy', [a]), b + ' with ' + a);
  }
});

test('Borrowed Limbs: after its first move of a turn that is not an attack, one step more without attacking, which shows it; once a turn (the occult audit)', () => {
  const s = hand([['major', 5, 2, Object.assign(Q('borrowedLimbs'), hidden)]], [['colonel', 0, 2]]);
  go(s, 'p0', 4, 2);
  const x = armed(s);
  assert.equal(x && x.src, 'borrowedLimbs');
  assert.ok(x.noAttack && x.oneStep);
  assert.ok(!Engine.byId(s, 'p0').revealed, 'the first move shows nothing');
  go(s, 'p0', 3, 2);
  assert.ok(Engine.byId(s, 'p0').revealed, 'the borrowed step shows it');
  endTurn(s);
  go(s, 'p0', 3, 3);
  assert.equal(armed(s) && armed(s).src, 'borrowedLimbs', 'again on the next turn (once a fight before the occult audit)');
  const t = hand([['major', 4, 2, Q('borrowedLimbs')]], [['runner', 3, 2], ['colonel', 0, 2]]);
  go(t, 'p0', 3, 2);
  assert.ok(!armed(t), 'never after an attack');
});

test('Borrowed Skin: after a kill, hidden wearing the horror’s rank; the horrors’ marks stay; a fall or a look tears it for 2 sanity', () => {
  const s = hand([['major', 4, 2, Q('borrowedSkin')]], [['runner', 3, 2], ['colonel', 0, 2]]);
  Engine.learn(s, 'enemy', 'p0', ['warlord'], 'probe');
  go(s, 'p0', 3, 2);
  const p = Engine.byId(s, 'p0');
  assert.ok(!p.revealed, 'out of sight');
  assert.equal(p.mask, 'runner', 'wearing the rank it killed');
  assert.ok((s.facts.enemy.p0 || []).length, 'what the horrors had learned of it stays learned');
  assert.equal(s.memo.player.wornSkin.p0, 'runner');
  assert.ok(!Engine.viewFor(s, 'enemy').memo.player.wornSkin, 'the horrors never learn which soldier wears it');
  // Not against a trap, and once a fight.
  const t = hand([['sapper', 4, 2, Q('borrowedSkin')]], [['mine', 3, 2], ['colonel', 0, 2]]);
  go(t, 'p0', 3, 2);
  assert.ok(Engine.byId(t, 'p0').revealed && !Engine.byId(t, 'p0').mask, 'a trap has no rank to wear');
  // The run: the skin comes off when the horrors attack it.
  const run = runWith(['borrowedSkin'], 20, [['runner', 3, 2], ['colonel', 1, 2], ['seer', 0, 3]]);
  Run.playerMove(run, { pieceId: 'p0', r: 3, c: 2 });
  const g = run.fight.game;
  assert.equal(Engine.byId(g, 'p0').mask, 'runner');
  g.turn = 'enemy';
  const before = run.sanity;
  Run.playerMove(run, { pieceId: 'e1', r: 2, c: 2 });
  g.turn = 'enemy';
  Run.playerMove(run, { pieceId: 'e1', r: 3, c: 2 });
  assert.ok(!g.memo.player.wornSkin || !g.memo.player.wornSkin.p0, 'torn');
  assert.ok(before - run.sanity >= C.MUTATIONS.borrowedSkin.skin, 'the torn skin costs its price (and the fall its toll)');
});

test('Echo Flesh: its first fall compares it with each hidden horror around it, and the nearest soldier keeps a Recon', () => {
  const s = hand([['sapper', 4, 2, Q('echoFlesh')], ['runner', 5, 3]],
    [['colonel', 3, 2], ['assassin', 3, 3, hidden], ['captain', 4, 3, hidden], ['seer', 0, 2]]);
  go(s, 'p0', 3, 2);
  assert.ok(!Engine.byId(s, 'p0').alive);
  const f = s.facts.player;
  assert.ok((f.e1 || []).length, 'the 1 beside it is marked');
  assert.ok((f.e2 || []).length, 'the 6 beside it is marked');
  assert.ok(!(f.e2 || []).includes('captain'), 'marks rule out, never name: the 6 still may be a 6');
  const kept = bank(s).filter(b => b.src === 'echoFlesh');
  assert.equal(kept.length, 1);
  assert.equal(kept[0].by, 'p1');
  assert.equal(kept[0].type, 'recon');
  // Grief: its fall costs one more.
  const run = Run.newRun({ seed: 7, start: 'grandarmy' });
  assert.equal(Run.tollParts(run, 'major', ['echoFlesh']).mutation, C.MUTATION.grief + C.MUTATIONS.echoFlesh.grief);
});

test('Rooted Flesh: a rank higher in defence after a turn unmoved; nothing shifts it; an extra move only to attack', () => {
  const s = hand([['major', 4, 2, Q('rootedFlesh')], ['runner', 5, 0]], [['major', 2, 2], ['colonel', 0, 2]]);
  assert.equal(fight(s, 'e0', 'p0'), 'both', 'not yet rooted: a 4 against a 4');
  go(s, 'p1', 4, 0);
  endTurn(s);
  assert.ok(Engine.rootedNow(s, Engine.byId(s, 'p0')));
  assert.equal(fight(s, 'e0', 'p0'), 'defender', 'rooted: it defends as a 5');
  s.turn = 'player';
  go(s, 'p0', 3, 2);
  assert.ok(!Engine.rootedNow(s, Engine.byId(s, 'p0')), 'its own move uproots it');
  // An extra move: only to attack.
  const t = hand([['major', 4, 2, Q('rootedFlesh')]], [['runner', 3, 2], ['colonel', 0, 0]]);
  t.extra.player = { armed: true, src: 'test', type: 'move', lock: { only: 'p0' } };
  const ms = movesOf(t, 'p0');
  assert.ok(ms.length && ms.every(m => m.attack), 'only attacks');
  // A banked free step and a swap pass it by; a shift does not move it.
  const u = hand([['major', 4, 2, Q('rootedFlesh')], ['runner', 4, 3]], [['colonel', 0, 2]]);
  assert.ok(!Engine.swapStep(u, Engine.byId(u, 'p0'), Engine.byId(u, 'p1')));
  u.memo.player.bank = [{ src: 'test', type: 'step', by: 'p0', free: true }];
  assert.ok(!Engine.ACTIONS.drawBanked.canUse(Engine.viewFor(u, 'player'), 'player'), 'a kept step is never a rooted soldier’s');
});

test('the Unseen Mouth starts face up, and feeds 3 sanity once a fight on a 5 or higher it knew', () => {
  const s = hand([['major', 4, 2, Object.assign(Q('unseenMouth'), hidden)]], [['colonel', 0, 2]]);
  s.phase = 'deploy';
  Engine.startBattle(s);
  assert.ok(Engine.byId(s, 'p0').revealed, 'face up');
  const run = runWith(['unseenMouth'], 20, [['major', 3, 2], ['sapper', 2, 2], ['seer', 0, 2]]);
  run.fight.game.pieces[0].type = 'captain';
  const before = run.sanity;
  Run.playerMove(run, { pieceId: 'p0', r: 3, c: 2 });
  assert.equal(run.sanity - before, 0, 'a 4 is not enough');
  const r2 = runWith(['unseenMouth'], 20, [['colonel', 3, 2], ['sapper', 2, 2], ['seer', 0, 2]]);
  r2.fight.game.pieces[0].type = 'captain';
  const b2 = r2.sanity;
  Run.playerMove(r2, { pieceId: 'p0', r: 3, c: 2 });
  assert.equal(r2.sanity - b2, C.MUTATIONS.unseenMouth.mouth, 'a known 5 feeds it');
  const r3 = runWith(['unseenMouth'], 20, [['colonel', 3, 2, hidden], ['sapper', 2, 2], ['seer', 0, 2]]);
  r3.fight.game.pieces[0].type = 'captain';
  const b3 = r3.sanity;
  Run.playerMove(r3, { pieceId: 'p0', r: 3, c: 2 });
  assert.equal(r3.sanity - b3, 0, 'never a horror it did not know');
});

test('Impossible Anatomy: no 1, Dynamite or Giant-killer strikes it down; the ranks decide; traps and martyrs as ever', () => {
  const s = hand([['warlord', 4, 2, Q('impossibleAnatomy')]], [['assassin', 3, 2], ['colonel', 0, 2]]);
  s.turn = 'enemy';
  assert.equal(fight(s, 'e0', 'p0'), 'defender', 'the 1 strikes and fails');
  const plain = hand([['warlord', 4, 2]], [['assassin', 3, 2], ['colonel', 0, 2]]);
  plain.turn = 'enemy';
  assert.equal(fight(plain, 'e0', 'p0'), 'attacker');
  const gk = hand([['captain', 4, 2, Q('impossibleAnatomy')]], [['sapper', 3, 2, Q('slayer', 'slayer')], ['colonel', 0, 2]]);
  gk.turn = 'enemy';
  assert.equal(fight(gk, 'e0', 'p0'), 'defender', 'a Giant-killer fails too');
  const mine = hand([['captain', 4, 2, Q('impossibleAnatomy')]], [['mine', 3, 2], ['colonel', 0, 2]]);
  assert.equal(fight(mine, 'p0', 'e0'), 'defender', 'a trap is a trap');
  const run = Run.newRun({ seed: 7, start: 'grandarmy' });
  assert.equal(Run.tollParts(run, 'captain', ['impossibleAnatomy']).mutation, C.MUTATION.grief + C.MUTATIONS.impossibleAnatomy.grief);
});

test('Empty Flesh never wears a disguise, and each time the horrors show it, it keeps a tactical action for a turn (the occult audit)', () => {
  const s = hand([['major', 4, 2, Object.assign(Q('emptyFlesh'), hidden)]], [['colonel', 0, 2]]);
  assert.ok(Engine.unmaskable(s, Engine.byId(s, 'p0')), 'no face on it');
  s.turn = 'enemy';
  Engine.withEvent(s, {}, () => Engine.reveal(s, Engine.byId(s, 'p0'), 'rule'));
  const kept = bank(s).filter(b => b.src === 'emptyFlesh');
  assert.equal(kept.length, 1);
  assert.ok(kept[0].type === 'act' && !kept[0].free && kept[0].until === 0, 'a tactical action');
  // Hidden again and shown again: another (each time, no longer once a fight).
  Engine.byId(s, 'p0').revealed = false;
  Engine.withEvent(s, {}, () => Engine.reveal(s, Engine.byId(s, 'p0'), 'rule'));
  assert.equal(bank(s).filter(b => b.src === 'emptyFlesh').length, 2, 'each time');
  // It lasts the player's next turn, and no longer.
  s.turn = 'player';
  assert.ok(Engine.ACTIONS.drawBanked.canUse(Engine.viewFor(s, 'player'), 'player'));
  s.moves.player = 1;
  assert.ok(!Engine.ACTIONS.drawBanked.canUse(Engine.viewFor(s, 'player'), 'player'), 'gone after that turn');
  // Shown by its own side's doing (its own attack on its turn): nothing kept.
  const t = hand([['major', 4, 2, Object.assign(Q('emptyFlesh'), hidden)]], [['runner', 3, 2], ['colonel', 0, 2]]);
  go(t, 'p0', 3, 2);
  assert.ok(!bank(t).some(b => b.src === 'emptyFlesh'));
});

test('the Deathless keeps a move that may attack when it rises, for 3 sanity as it is drawn; it never rises by itself', () => {
  const s = hand([['major', 4, 2, Q('theDeathless')]], [['colonel', 3, 2], ['seer', 0, 2]]);
  go(s, 'p0', 3, 2);
  assert.ok(!Engine.byId(s, 'p0').alive, 'no rising of its own');
  const t = hand([['major', 4, 2, Q('theDeathless', 'secondHeart')]], [['colonel', 3, 2], ['seer', 0, 2]]);
  go(t, 'p0', 3, 2);
  assert.ok(Engine.byId(t, 'p0').alive, 'Second Heart stands it up');
  const kept = bank(t).filter(b => b.src === 'theDeathless');
  assert.equal(kept.length, 1);
  assert.equal(kept[0].type, 'move');
  assert.equal(kept[0].price, 3);
  // The run: drawn, it is paid.
  const run = runWith(['theDeathless', 'secondHeart'], 20, [['colonel', 3, 2], ['sapper', 2, 2], ['seer', 0, 2]]);
  Run.playerMove(run, { pieceId: 'p0', r: 3, c: 2 });
  const g = run.fight.game;
  g.turn = 'player';
  const ts = Engine.ACTIONS.drawBanked.targets(Engine.viewFor(g, 'player'), 'player').filter(x => x.src === 'theDeathless');
  assert.ok(ts.length);
  const before = run.sanity;
  assert.ok(Run.useAction(run, 'drawBanked', ts[0]));
  assert.equal(before - run.sanity, C.MUTATIONS.theDeathless.cost);
});

test('the Hollow Carapace survives its first trap where it stood, the trap standing; it attacks a rank lower', () => {
  const s = hand([['major', 4, 2, Q('hollowCarapace')]], [['mine', 3, 2], ['colonel', 0, 2]]);
  const ev = go(s, 'p0', 3, 2);
  const p = Engine.byId(s, 'p0'), m = Engine.byId(s, 'e0');
  assert.ok(p.alive && p.r === 4 && p.c === 2, 'standing where it stood');
  assert.ok(m.alive && m.revealed, 'the trap stands, shown');
  assert.equal(ev.attack.result, 'withdrew');
  endTurn(s);
  go(s, 'p0', 3, 2);
  assert.ok(!Engine.byId(s, 'p0').alive, 'once a fight');
  const r = hand([['major', 4, 2, Q('hollowCarapace')]], [['major', 3, 2], ['colonel', 0, 2]]);
  assert.equal(fight(r, 'p0', 'e0'), 'defender', 'a 4 attacks as a 3');
  // Gills never draws back, but the carapace is not a draw-back.
  const g = hand([['major', 4, 2, Q('hollowCarapace', 'gills')]], [['mine', 3, 2], ['colonel', 0, 2]]);
  go(g, 'p0', 3, 2);
  assert.ok(Engine.byId(g, 'p0').alive);
});

test('the Joined Flesh: a rank higher beside another mutated soldier, a rank lower alone', () => {
  const s = hand([['major', 4, 2, Q('joinedFlesh')], ['runner', 4, 3, Q('gills')]], [['major', 3, 2], ['colonel', 0, 2]]);
  assert.equal(fight(s, 'p0', 'e0'), 'attacker', 'joined: a 4 attacks as a 5');
  const alone = hand([['major', 4, 2, Q('joinedFlesh')], ['runner', 4, 3]], [['captain', 3, 2], ['colonel', 0, 2]]);
  alone.pieces.find(p => p.id === 'e0').type = 'sapper';
  assert.equal(fight(alone, 'p0', 'e0'), 'both', 'alone: a 4 attacks as a 3');
  const phase = hand([['major', 4, 2, Q('joinedFlesh', 'phaseFlesh')], ['runner', 4, 3, Q('gills')]], [['major', 3, 2], ['colonel', 0, 2]]);
  assert.equal(fight(phase, 'p0', 'e0'), 'both', 'Phase Flesh: no friend lifts it, joined or not');
});

/* ---------- The relics and the lore ---------- */
test('the mutation relics: printed, priced, a pixel icon each, and each declares how copies stack', () => {
  // The Perfect Specimen became a tactic in phase 4 (docs/ENGINE_REWORK.md section 4): from Floor III, for mutations.
  assert.ok(C.TACTICS.perfect_specimen.floorMin === 3 && C.TACTICS.perfect_specimen.needs === 'mutations');
  for (const id of RELICS.filter(id => id !== 'perfect_specimen')) {
    const R = C.RELICS[id];
    assert.ok(R && R.name && R.lore && R.text && R.price && ['uncommon', 'rare'].includes(R.rarity), id);
    assert.ok(!R.flag, id + ' is the game’s, no flag');
    assert.ok(ICONS[R.icon] && ICONS[R.icon].rows.length === 16, id + ' has its 16x16 icon');
    assert.ok(R.stack && R.stack.kind && R.stack.line(2), id + ' declares its stack');
  }
  assert.ok(ICONS[C.LORE.unnaturalLineage.icon]);
});

// The Anatomist’s Notes hold the Flesh Catalogue's discount since the relic audit's part 5b.
test('the Anatomist’s Notes (the Flesh Catalogue) take 2 a copy off a mutation, never under 4', () => {
  const run = Run.newRun({ seed: 7, start: 'grandarmy' });
  const base = Run.mutationPrice(run, 'gills');
  run.relics.push('anatomists_notes');
  assert.equal(Run.mutationPrice(run, 'gills'), base - 2);
  run.relics.push('anatomists_notes', 'anatomists_notes', 'anatomists_notes', 'anatomists_notes');
  assert.equal(Run.mutationPrice(run, 'gills'), C.MUTATION.least, 'never under the floor');
});

test('the Black Anatomy: a rank higher in attack for every two mutations a soldier holds', () => {
  const s = hand([['major', 4, 2, Q('gills', 'lidless')]], [['colonel', 3, 2], ['seer', 0, 2]], { blackAnatomy: 1 });
  assert.equal(fight(s, 'p0', 'e0'), 'both', 'two mutations: a 4 attacks as a 5');
  const one = hand([['major', 4, 2, Q('gills')]], [['colonel', 3, 2], ['seer', 0, 2]], { blackAnatomy: 1 });
  assert.equal(fight(one, 'p0', 'e0'), 'defender');
  const def = hand([['major', 4, 2, Q('gills', 'lidless')]], [['colonel', 3, 2], ['seer', 0, 2]], { blackAnatomy: 1 });
  def.turn = 'enemy';
  assert.equal(fight(def, 'e0', 'p0'), 'attacker', 'never in defence');
});

test('the Perfect Specimen: four mutations or more keep a move each fight, no attack; never for a Rooted one', () => {
  const s = hand([['major', 4, 2, Object.assign(Q('gills', 'lidless', 'secondHeart', 'stoneBones'), hidden)], ['runner', 5, 0, Q('gills')]], [['colonel', 0, 2]], { perfectSpecimen: 1 });
  s.phase = 'deploy';
  Engine.startBattle(s);
  const kept = bank(s).filter(b => b.src === 'perfectSpecimen');
  assert.equal(kept.length, 1);
  assert.equal(kept[0].by, 'p0');
  assert.ok(kept[0].noAttack);
  const r = hand([['major', 4, 2, Q('gills', 'lidless', 'secondHeart', 'rootedFlesh')]], [['runner', 3, 2], ['colonel', 0, 2]], { perfectSpecimen: 1 });
  r.phase = 'deploy';
  Engine.startBattle(r);
  r.extra.player = Object.assign({ armed: true, lock: { only: 'p0' } }, bank(r)[0]);
  assert.ok(!movesOf(r, 'p0').length, 'a Rooted soldier never moves by it (its move may not attack)');
});

test('the Perfect Specimen held many times: one counted entry a soldier, however many copies (never one a copy)', () => {
  const mk = k => started(hand([['major', 4, 2, Q('gills', 'lidless', 'secondHeart', 'stoneBones')], ['runner', 5, 0, Q('gills')]], [['colonel', 0, 2]], { perfectSpecimen: k }));
  const three = bank(mk(3)).filter(b => b.src === 'perfectSpecimen');
  assert.equal(three.length, 1);
  assert.equal(three[0].n, 3);
  // Copies past Engine.MANY saturate there, and the bank still holds one entry.
  const many = bank(mk(Engine.MANY * 4)).filter(b => b.src === 'perfectSpecimen');
  assert.equal(many.length, 1);
  assert.equal(many[0].n, Engine.MANY);
});

test('a counted group: a draw takes one choice, a copy from every soldier of its group; the last copy clears them all', () => {
  const kept = n => [{ src: 'test', type: 'move', noAttack: true, by: 'p0', group: 'g', n }, { src: 'test', type: 'move', noAttack: true, by: 'p1', group: 'g', n },
    { src: 'other', type: 'move', noAttack: true, by: 'p1', n }];
  const draw = (s, by) => {
    const t = Engine.ACTIONS.drawBanked.targets(Engine.viewFor(s, 'player'), 'player').find(x => x.by === by && x.src === 'test');
    assert.ok(t, 'a target for ' + by);
    assert.ok(Engine.useAction(s, 'player', 'drawBanked', t));
  };
  const s = hand([['major', 4, 2], ['runner', 5, 0]], [['colonel', 0, 2]]);
  s.memo.player.bank = kept(2);
  draw(s, 'p1');
  assert.deepEqual(bank(s).map(b => [b.src, b.by, b.n]), [['test', 'p0', 1], ['test', 'p1', 1], ['other', 'p1', 2]], 'one choice gone from each; the other source untouched');
  const t = hand([['major', 4, 2], ['runner', 5, 0]], [['colonel', 0, 2]]);
  t.memo.player.bank = kept(1).map(b => (delete b.n, b));
  draw(t, 'p0');
  assert.deepEqual(bank(t).map(b => [b.src, b.by]), [['other', 'p1']], 'the group spent');
});

test('the Anatomist’s Notes: every three mutations taken, a free draft, one a floor a copy; its own gift never counts', () => {
  const run = Run.newRun({ seed: 11, start: 'grandarmy' });
  run.relics.push('anatomists_notes');
  const movers = run.army.filter(u => Engine.INFO[u.type].mover);
  const give = (u, id) => assert.ok(Run.gainMutation(run, u, id), id);
  give(movers[0], 'gills'); give(movers[1], 'gills');
  assert.equal(Run.boonsOf(run).length, 0);
  give(movers[2], 'lidless');
  assert.equal(Run.boonsOf(run).length, 1, 'the third makes a draft');
  const ch = Run.boonChoices(run, 0);
  assert.equal(ch.kind, 'notes');
  assert.ok(ch.draft.length >= 1 && ch.draft.length <= 3);
  // Lost and taken again: never counted again.
  movers[0].quirks = movers[0].quirks.filter(q => q !== 'gills');
  give(movers[0], 'gills');
  give(movers[3], 'lidless'); give(movers[4] || movers[3], 'manyJointed');
  assert.equal(Run.boonsOf(run).length, 1, 'one a floor: the next waits');
  const id = ch.draft[0], who = Run.mutationRecipients(run, id)[0];
  assert.ok(Run.claimBoon(run, 0, { id, uid: who.uid }));
  assert.ok(who.quirks.includes(id));
  assert.ok(run.anatomy.skip.includes(who.uid + ':' + id), 'its own gift never counts toward the next');
  assert.equal(Run.boonsOf(run).length, 0);
});

test('the Flesh Remembers: the first recruit of a floor may take a mutation a fellow holds; the giver keeps it', () => {
  const run = Run.newRun({ seed: 11, start: 'grandarmy' });
  run.relics.push('flesh_remembers');
  const major = run.army.find(u => u.type === 'major');
  Run.gainMutation(run, major, 'secondHeart');
  const offer = Run.rewardOptions(run, 'fight').find(o => o.lane === 'recruit');
  assert.ok(Run.takeOffer(run, offer));
  assert.equal(Run.boonsOf(run).length, 1);
  const ch = Run.boonChoices(run, 0);
  assert.equal(ch.kind, 'inherit');
  assert.ok(ch.ids.includes('secondHeart'));
  const recruit = run.army.find(u => u.uid === ch.uid);
  assert.ok(Run.claimBoon(run, 0, { id: 'secondHeart' }));
  assert.ok(recruit.quirks.includes('secondHeart'));
  assert.ok(major.quirks.includes('secondHeart'), 'the giver keeps it');
  const offer2 = Run.rewardOptions(run, 'fight').find(o => o.lane === 'recruit');
  Run.takeOffer(run, offer2);
  assert.equal(Run.boonsOf(run).length, 0, 'the first recruit of a floor only');
});

test('An Unnatural Lineage: the Changed come with a mutation more, unpriced', () => {
  const plain = Run.newRun({ seed: 5, start: 'grandarmy' });
  plain.act = 2;
  const run = Run.newRun({ seed: 5, start: 'grandarmy' });
  run.act = 2;
  run.lore = { unnaturalLineage: 1 };
  const a = Run.readingDraw(plain, 'changed', 1), b = Run.readingDraw(run, 'changed', 1);
  const muts = r => r.quirks.filter(q => C.MUTATIONS[q]).length;
  // The first recruit of each draft is drawn alike (the lineage's draws come after it).
  assert.equal(b.draft[0].type, a.draft[0].type);
  assert.equal(muts(b.draft[0]), muts(a.draft[0]) + 1, 'one mutation more');
  assert.equal(b.draft[0].lineage, 1);
  assert.equal(Run.changedCost(run, b.draft[0]), Run.changedCost(plain, a.draft[0]), 'the lineage’s mutation is not priced');
});

/* ---------- Brief section 10: compatibility and precedence ---------- */
test('Gills and Predatory Limbs never draw back, whatever gives a draw-back (Wary)', () => {
  for (const m of ['gills', 'predatoryLimbs']) {
    const s = started(hand([['sapper', 4, 2, Q(m, 'wary')]], [['colonel', 3, 2], ['seer', 0, 2]]));
    go(s, 'p0', 3, 2);
    assert.ok(!Engine.byId(s, 'p0').alive, m + ': the drawback stands');
  }
  const w = started(hand([['sapper', 4, 2, Q('wary')]], [['colonel', 3, 2], ['seer', 0, 2]]));
  go(w, 'p0', 3, 2);
  assert.ok(Engine.byId(w, 'p0').alive, 'Wary alone draws back');
});

test('Many-jointed and Fleet: the runs are straight, the diagonal one square', () => {
  const s = hand([['sapper', 5, 2, Q('manyJointed', 'fleet')]], [['colonel', 0, 0]]);
  const ms = movesOf(s, 'p0');
  assert.ok(ms.some(m => m.r === 4 && m.c === 3), 'one square diagonally');
  assert.ok(!ms.some(m => m.r === 3 && m.c === 4 || m.r === 3 && m.c === 0), 'never a diagonal run');
  assert.ok(ms.some(m => m.r === 2 && m.c === 2), 'a straight run');
});

test('Lidless and Pale Hunger: the hunger still starts it face up', () => {
  const s = hand([['major', 4, 2, Object.assign(Q('lidless', 'paleHunger'), hidden)]], [['colonel', 0, 2]]);
  s.phase = 'deploy';
  Engine.startBattle(s);
  assert.ok(Engine.byId(s, 'p0').revealed);
});

test('Stone Bones and an extra move: a resting soldier takes none', () => {
  const s = hand([['major', 4, 2, Q('stoneBones')], ['runner', 5, 0]], [['seer', 3, 2], ['colonel', 0, 2]]);
  go(s, 'p0', 3, 2);
  assert.ok(Engine.byId(s, 'p0').alive && !Engine.byId(s, 'e0').alive, 'its attack won');
  endTurn(s);
  s.extra.player = { armed: true, src: 'test', type: 'move', lock: { only: 'p0' } };
  assert.ok(!movesOf(s, 'p0').length, 'resting');
});

test('Second Heart and the Twice-Signed Certificate: each stands it up once; the Deathless answers each rising', () => {
  const s = hand([['major', 4, 2, Q('secondHeart', 'theDeathless')]], [['colonel', 3, 2], ['captain', 2, 2], ['seer', 0, 2]], { twoDeaths: 1 });
  go(s, 'p0', 3, 2);
  const p = Engine.byId(s, 'p0');
  assert.ok(p.alive, 'it rises');
  assert.equal(bank(s).filter(b => b.src === 'theDeathless').length, 1, 'once a fight, however it rises');
});

test('the Long Arm and a trap: the reach is no way past a trap’s rules', () => {
  const s = hand([['major', 5, 2, Q('longArm')]], [['mine', 3, 2], ['colonel', 0, 2]]);
  const reach = movesOf(s, 'p0').find(m => m.r === 3 && m.c === 2);
  assert.ok(reach && reach.attack);
  go(s, 'p0', 3, 2);
  assert.ok(!Engine.byId(s, 'p0').alive && Engine.byId(s, 'e0').alive, 'the trap destroys it as ever');
});

test('the Brood Within and the Barracks Door: no brood crawls out where the door is shut', () => {
  const s = hand([['major', 4, 2, Q('broodWithin')]], [['colonel', 3, 2], ['seer', 0, 2]], { doorThatCloses: 1 });
  go(s, 'p0', 3, 2);
  assert.ok(!s.pieces.some(p => p.temp && p.owner === 'player'));
});

test('the Copying Press never doubles a mutation: one rank of Stone Bones, one Hollow Carapace', () => {
  const s = hand([['major', 4, 2, Q('hollowCarapace')]], [['sapper', 3, 2], ['seer', 0, 2]], { abilityMult: 2 });
  assert.equal(fight(s, 'p0', 'e0'), 'both', 'a 4 attacks as a 3 (a tie with the 3), never a 2');
  const b = hand([['major', 4, 2, Q('stoneBones')]], [['colonel', 3, 2], ['seer', 0, 2]], { abilityMult: 2 });
  b.turn = 'enemy';
  assert.equal(fight(b, 'e0', 'p0'), 'both', 'Stone Bones: a 4 defends as a 5, never a 6');
});
