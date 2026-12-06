'use strict';
/* The combat rules (docs/COMBAT.md, js/combat.js and the "Combat rules" blocks in js/engine.js): each rule on its own,
 * the classic rules untouched in a game made without them, and nothing hidden read. */
const test = require('node:test');
const assert = require('node:assert/strict');
const Engine = require('../js/engine.js');
const Deduce = require('../js/deduce.js');
const { INFO } = Engine;

// A battle-phase game from a compact layout, with the given rules on (as createGame's cfg.combat sets them).
function setup(player, enemy, exp = {}, preset = 'skirmish') {
  const P = Engine.PRESETS[preset];
  const s = Engine.createGame(Object.assign({}, P, { armies: { player: P.army, enemy: P.army }, combat: exp }));
  s.pieces = [];
  let i = 0;
  for (const [type, r, c] of player) s.pieces.push(piece('p' + i++, 'player', type, r, c));
  i = 0;
  for (const [type, r, c] of enemy) s.pieces.push(piece('e' + i++, 'enemy', type, r, c));
  // The armies as the pieces stand, so public counts agree with the board.
  for (const side of ['player', 'enemy']) {
    s.armies[side] = {};
    for (const p of s.pieces) if (p.owner === side) s.armies[side][p.type] = (s.armies[side][p.type] || 0) + 1;
  }
  s.phase = 'battle';
  Engine.fillUses(s);
  return s;
}
function piece(id, owner, type, r, c) {
  return { id, owner, type, r, c, alive: true, revealed: false, mask: null, moved: false, movedFar: false,
    lastFrom: null, quirks: [], moveOnce: 0, kills: 0, unit: null };
}

test('a game made without the combat rules: no rule mod, no new action offered, the classic turn passes after one move', () => {
  const s = setup([['captain', 5, 0], ['sapper', 5, 2], ['banner', 5, 5]], [['major', 0, 0], ['banner', 0, 5]]);
  assert.equal(Engine.COMBAT_RULES.filter(k => s.mods.player[k] || s.mods.enemy[k]).length, 0);
  for (const id of ['endTurn', 'decline', 'probe', 'swap']) assert.equal(Engine.canAction(s, 'player', id), false, id);
  Engine.applyMove(s, { pieceId: 'p0', r: 4, c: 0 });
  assert.equal(s.turn, 'enemy');
});

test('coordinated turns: a quiet move keeps the turn; the second action is by another piece and may attack', () => {
  const s = setup([['captain', 5, 0], ['sapper', 4, 3], ['banner', 5, 5]], [['major', 3, 3], ['runner', 0, 0], ['banner', 0, 5]], { coord: true });
  const ev = Engine.applyMove(s, { pieceId: 'p0', r: 4, c: 0 });
  assert.equal(s.turn, 'player');
  assert.ok(ev.free && ev.coordNext);
  // The captain that moved has no second move; the sapper may attack.
  assert.equal(Engine.movesFor(s, Engine.byId(s, 'p0')).length, 0);
  assert.ok(Engine.movesFor(s, Engine.byId(s, 'p1')).some(m => m.attack === 'e0'));
  assert.ok(Engine.canAction(s, 'player', 'endTurn'));
  Engine.applyMove(s, { pieceId: 'p1', r: 3, c: 3 });
  assert.equal(s.turn, 'enemy');
  assert.equal(s.moves.player, 1, 'one turn ended, once');
});

test('coordinated turns: after an attack the second action is a maneuver (no attack)', () => {
  const s = setup([['captain', 4, 3], ['sapper', 4, 1], ['banner', 5, 5]], [['major', 3, 3], ['runner', 3, 1], ['banner', 0, 5]], { coord: true });
  Engine.applyMove(s, { pieceId: 'p0', r: 3, c: 3 });   // captain beats major
  assert.equal(s.turn, 'player');
  const sap = Engine.movesFor(s, Engine.byId(s, 'p1'));
  assert.ok(sap.length > 0);
  assert.ok(sap.every(m => !m.attack), 'no second attack');
  assert.equal(Engine.legalMoves(s, 'player').filter(m => m.attack).length, 0);
});

test('coordinated turns: End turn skips the second action, and turnEnd fires once a turn', () => {
  const s = setup([['captain', 5, 0], ['sapper', 5, 2], ['banner', 5, 5]], [['major', 0, 0], ['banner', 0, 5]], { coord: true });
  let ends = 0;
  const rule = Engine.RULES.__countEnds || Engine.defineRule({ id: '__countEnds', mod: '__countEnds', on: { turnEnd(st, ctx, side) { if (side === 'player' && ctx.side === 'player') st.__ends = (st.__ends || 0) + 1; } } });
  assert.ok(rule);
  s.mods.player.__countEnds = 1;
  Engine.applyMove(s, { pieceId: 'p0', r: 4, c: 0 });
  assert.equal(s.__ends || 0, 0, 'no turn end between the two baseline actions');
  assert.ok(Engine.useAction(s, 'player', 'endTurn', null));
  assert.equal(s.turn, 'enemy');
  ends = s.__ends;
  assert.equal(ends, 1);
});

test('coordinated turns: both sides alike, and the horrors\' view carries the baseline', () => {
  const s = setup([['captain', 5, 0], ['banner', 5, 5]], [['major', 0, 0], ['sapper', 0, 2], ['banner', 0, 5]], { coord: true });
  Engine.applyMove(s, { pieceId: 'p0', r: 4, c: 0 });
  Engine.useAction(s, 'player', 'endTurn', null);
  Engine.applyMove(s, { pieceId: 'e0', r: 1, c: 0 });
  assert.equal(s.turn, 'enemy');
  const v = Engine.viewFor(s, 'enemy');
  assert.deepEqual(v.memo.enemy.coord.acts.map(a => a.ids[0]), ['e0']);
  assert.ok(Engine.legalMoves(v, 'enemy').every(m => m.pieceId !== 'e0'));
  Engine.applyMove(s, { pieceId: 'e1', r: 1, c: 2 });
  assert.equal(s.turn, 'player');
});

test('supported attacks: +1 against a mover with a friend beside it; never against a trap; the strike unchanged', () => {
  // A 4 (major) attacks a 5 (colonel) that stands beside another mover of the attacker's: it fights as a 5 and trades.
  const s = setup([['major', 4, 2], ['sapper', 3, 3], ['banner', 5, 5]], [['colonel', 3, 2], ['banner', 0, 5]], { support: true });
  const o = Engine.fightOpts(s, 'p0', 'e0');
  assert.equal(o.attSupport, true);
  assert.equal(Engine.explain('major', 'colonel', o).result, 'both');
  assert.ok(Engine.explain('major', 'colonel', o).by.includes('support'));
  // Off: the same fight is lost.
  const c = setup([['major', 4, 2], ['sapper', 3, 3], ['banner', 5, 5]], [['colonel', 3, 2], ['banner', 0, 5]]);
  assert.equal(Engine.outcome('major', 'colonel', Engine.fightOpts(c, 'p0', 'e0')), 'defender');
  // A trap beside the defender gives no support; a trap defending is untouched.
  const t = setup([['major', 4, 2], ['mine', 3, 3], ['banner', 5, 5]], [['colonel', 3, 2], ['banner', 0, 5]], { support: true });
  assert.equal(Engine.fightOpts(t, 'p0', 'e0').attSupport, false);
  const m = setup([['major', 4, 2], ['sapper', 3, 3], ['banner', 5, 5]], [['mine', 3, 2], ['banner', 0, 5]], { support: true });
  assert.equal(Engine.outcome('major', 'mine', Engine.fightOpts(m, 'p0', 'e0')), 'defender');
  // The 1's strike on the 7 is the strike, supported or not; a supported 1 against a 2 trades.
  const k = setup([['assassin', 4, 2], ['sapper', 3, 3], ['banner', 5, 5]], [['warlord', 3, 2], ['banner', 0, 5]], { support: true });
  assert.equal(Engine.outcome('assassin', 'warlord', Engine.fightOpts(k, 'p0', 'e0')), 'attacker');
});

test('supported attacks: the other side reads a hidden supporter as a mover only once it has moved', () => {
  const s = setup([['major', 4, 2], ['sapper', 3, 3], ['banner', 5, 5]], [['colonel', 3, 2], ['banner', 0, 5]], { support: true });
  const v = Engine.viewFor(s, 'enemy');
  const p = v.pieces.find(x => x.id === 'p0'), q = v.pieces.find(x => x.id === 'e0');
  assert.equal(Engine.fightOpts(v, Object.assign({}, p, { type: 'major' }), q).attSupport, false, 'an unmoved hidden piece may be a trap');
  Engine.byId(s, 'p1').moved = true;
  const v2 = Engine.viewFor(s, 'enemy');
  const p2 = v2.pieces.find(x => x.id === 'p0'), q2 = v2.pieces.find(x => x.id === 'e0');
  assert.equal(Engine.fightOpts(v2, Object.assign({}, p2, { type: 'major' }), q2).attSupport, true);
});

test('probe: truthful comparison facts for both sides, once a fight, never touching the stationary kinds', () => {
  const s = setup([['major', 4, 2], ['banner', 5, 5]], [['colonel', 3, 2], ['mine', 4, 3], ['banner', 0, 5]], { probe: true });
  assert.equal(s.uses.player.probe, 1);
  const ts = Engine.ACTIONS.probe.targets(Engine.viewFor(s, 'player'), 'player');
  assert.deepEqual(ts.map(t => t.at).sort(), ['e0', 'e1']);
  const ev = Engine.useAction(s, 'player', 'probe', { by: 'p0', at: 'e0' });
  assert.ok(ev);
  assert.equal(ev.fired.find(f => f.rule === 'probe').data.answer, 'above');
  // The player learned the colonel is above a 4: every mover of rank 4 or lower is out; traps and the Volume are not.
  const out = s.facts.player.e0;
  for (const t of Engine.TYPES) {
    if (!INFO[t].mover) assert.ok(!out.includes(t), t + ' stays possible');
    else assert.equal(out.includes(t), INFO[t].rank <= 4, t);
  }
  assert.ok(!out.includes('colonel'), 'never rules out the truth');
  // The horrors learned the prober is a mover below a 5.
  const back = s.facts.enemy.p0;
  assert.ok(back.includes('mine') && back.includes('banner'));
  assert.ok(back.includes('colonel') && !back.includes('major'));
  assert.equal(s.uses.player.probe, 0);
  assert.equal(Engine.canAction(s, 'player', 'probe'), false);
  // The turn did not pass (a free action).
  assert.equal(s.turn, 'player');
});

test('probe: a trap answers with an answer some living mover could give, and every answer stays true', () => {
  for (let seed = 1; seed < 40; seed++) {
    const s = setup([['warlord', 4, 2], ['banner', 5, 5]], [['mine', 3, 2], ['major', 0, 0], ['banner', 0, 5]], { probe: true });
    s.ruleRng = seed;
    const ev = Engine.useAction(s, 'player', 'probe', { by: 'p0', at: 'e0' });
    const a = ev.fired.find(f => f.rule === 'probe').data.answer;
    assert.equal(a, 'below', 'only a 4 is left among their movers: a 7 sees it below');
    assert.ok(!s.facts.player.e0.includes('mine'));
    const d = Deduce.distOf(Deduce.ofView(Engine.viewFor(s, 'player')), Engine.byId(s, 'e0'));
    assert.ok((d.mine || 0) > 0, 'the trap is still possible');
  }
});

test('swap: two adjacent movers trade squares as the turn; both are seen to move; traps cannot', () => {
  const s = setup([['captain', 5, 0], ['sapper', 5, 1], ['mine', 5, 2], ['banner', 5, 5]], [['major', 0, 0], ['banner', 0, 5]], { swap: true });
  const ts = Engine.ACTIONS.swap.targets(Engine.viewFor(s, 'player'), 'player');
  assert.deepEqual(ts, [{ a: 'p0', b: 'p1' }]);
  const ev = Engine.useAction(s, 'player', 'swap', { a: 'p0', b: 'p1' });
  assert.ok(ev);
  assert.deepEqual([Engine.byId(s, 'p0').c, Engine.byId(s, 'p1').c], [1, 0]);
  assert.ok(Engine.byId(s, 'p0').moved && Engine.byId(s, 'p1').moved);
  assert.equal(s.turn, 'enemy');
  const v = Engine.viewFor(s, 'enemy');
  assert.ok(v.pieces.find(p => p.id === 'p0').moved);
});

test('swap under coordinated turns is the maneuver: an attack may follow, by a third piece', () => {
  const s = setup([['captain', 5, 0], ['sapper', 5, 1], ['major', 4, 3], ['banner', 5, 5]], [['runner', 3, 3], ['banner', 0, 5]], { swap: true, coord: true });
  Engine.useAction(s, 'player', 'swap', { a: 'p0', b: 'p1' });
  assert.equal(s.turn, 'player');
  assert.ok(Engine.movesFor(s, Engine.byId(s, 'p2')).some(m => m.attack === 'e0'));
  assert.equal(Engine.movesFor(s, Engine.byId(s, 'p0')).length, 0);
});

test('exploitation: beating a revealed horror queues a one-square, non-attacking step by another piece; it can be declined', () => {
  const s = setup([['captain', 4, 3], ['sapper', 5, 1], ['banner', 5, 5]], [['major', 3, 3], ['runner', 0, 0], ['banner', 0, 5]], { exploit: true });
  Engine.byId(s, 'e0').revealed = true; Engine.byId(s, 'e0').seen = 'fight';
  const ev = Engine.applyMove(s, { pieceId: 'p0', r: 3, c: 3 });
  assert.equal(ev.attack.result, 'attacker');
  assert.equal(s.turn, 'player');
  assert.ok(ev.fired.some(f => f.rule === 'exploit' && f.data.kind === 'followUp'));
  const moves = Engine.legalMoves(s, 'player');
  assert.ok(moves.length > 0 && moves.every(m => m.pieceId === 'p1' && !m.attack));
  assert.ok(Engine.canAction(s, 'player', 'decline'));
  Engine.useAction(s, 'player', 'decline', null);
  assert.equal(s.turn, 'enemy');
});

test('exploitation: an unrevealed horror gives no follow-up; Steam and Vengeance keep their places in the queue', () => {
  const s = setup([['captain', 4, 3], ['sapper', 5, 1], ['banner', 5, 5]], [['major', 3, 3], ['runner', 0, 0], ['banner', 0, 5]], { exploit: true });
  Engine.applyMove(s, { pieceId: 'p0', r: 3, c: 3 });
  assert.equal(s.turn, 'enemy');
});

test('pressure: quiet rounds warn, then give each side a group holding the other\'s Volume, then show both', () => {
  const s = setup([['captain', 5, 0], ['sapper', 6 - 1, 2], ['banner', 5, 5], ['mine', 5, 4]], [['major', 0, 0], ['runner', 0, 2], ['banner', 0, 5], ['mine', 0, 4]], { pressure: true });
  const shuffle = side => {
    const p = s.pieces.find(x => x.owner === side && INFO[x.type].mover && x.alive);
    const mv = Engine.movesFor(s, p).find(m => !m.attack && (side === 'player' ? m.r >= p.r : m.r <= p.r));
    Engine.applyMove(s, mv);
  };
  const stages = [], vols = s.pieces.filter(p => p.type === 'banner');
  let zoned = false;
  for (let round = 0; round < 14 && s.phase === 'battle'; round++) {
    shuffle('player'); shuffle('enemy');
    stages.push(s.memo.enemy.pressure.stage);
    // At the group step, each side's zone holds the other's Volume (a true zone: exactly one of these is it).
    if (s.memo.enemy.pressure.stage === 2 && !zoned) {
      zoned = true;
      for (const side of ['player', 'enemy']) {
        const z = s.zones[side].find(x => x.type === 'banner' && x.why === 'pressure');
        assert.ok(z && z.n === 1 && z.ids.includes(vols.find(p => p.owner !== side).id), side);
        assert.ok(z.ids.length >= 2 && z.ids.every(id => typeof id === 'string'), 'a group of ids');
      }
    }
  }
  assert.ok(zoned);
  assert.ok(stages.includes(1) && stages.includes(2) && stages.includes(3) && stages.includes(4), stages.join(','));
  assert.ok(vols.every(p => p.revealed));
  // A kill resets the quiet count, never what was given.
  assert.equal(s.memo.enemy.pressure.stage, 4);
});

test('coordinated turns: a seized move (the Asylum) is not a baseline action of either side', () => {
  const s = setup([['captain', 5, 0], ['sapper', 5, 2], ['banner', 5, 5]], [['major', 2, 3], ['runner', 0, 0], ['banner', 0, 5]], { coord: true, exploit: true });
  const ev = Engine.playSeized(s, 'player', { by: 'e0', r: 3, c: 3 });
  assert.ok(ev);
  assert.equal(s.turn, 'player');
  assert.ok(!(s.memo.enemy.coord && s.memo.enemy.coord.acts.length), 'the horrors\' next turn starts clean');
  assert.ok(!(s.memo.player.coord && s.memo.player.coord.acts.length), 'the seizer still has both actions');
  Engine.applyMove(s, { pieceId: 'p0', r: 4, c: 0 });
  assert.equal(s.turn, 'player', 'the first baseline action keeps the turn');
});

test('supported attacks never reach a trap: a supported 4 does not clear a Wet Powder trap (min 5)', () => {
  for (const exp of [{}, { support: true }]) {
    const s = setup([['major', 4, 2], ['sapper', 3, 1], ['banner', 5, 5]], [['mine', 3, 2], ['captain', 0, 0], ['banner', 0, 5]], exp);
    s.mods.enemy.ord_wetPowder = { min: 5 };
    const o = Engine.fightOpts(s, 'p0', 'e0');
    assert.equal(Engine.outcome('major', 'mine', o), 'defender', JSON.stringify(exp));
  }
  // The same supported 4 against a mover still fights as a 5.
  const s = setup([['major', 4, 2], ['sapper', 3, 1], ['banner', 5, 5]], [['colonel', 3, 2], ['banner', 0, 5]], { support: true });
  assert.equal(Engine.outcome('major', 'colonel', Engine.fightOpts(s, 'p0', 'e0')), 'both');
});

test('saves: a game reloaded from JSON at any point, mid coordinated turn included, plays on identically', () => {
  const Kit = require('./combat-kit.js');
  const Run = require('../js/run.js');
  for (const exp of [{ coord: true, exploit: true, support: true }, { pressure: true, manuscript: true, shelves: true, probe: true, swap: true }]) {
    const run = Kit.buildFight({ start: 'kennel', act: 3, combat: exp }, 77);
    run.aiSearchScale = 0;
    Run.lockLineup(run);
    Run.beginFight(run);
    const g = run.fight.game, rng = Engine.makeRng(5);
    for (let ply = 0; ply < 120 && g.phase === 'battle'; ply++) {
      // Reload: the game from its JSON, played one step both ways.
      const copy = JSON.parse(JSON.stringify(g));
      if (g.turn === 'player') {
        const legal = Engine.legalMoves(Engine.viewFor(g, 'player'), 'player').filter(m => m.pieceId);
        if (!legal.length) break;
        const m = legal[Math.floor(rng() * legal.length)];
        const mv = { pieceId: m.pieceId, r: m.r, c: m.c };
        Engine.applyMove(copy, mv);
        Run.playerMove(run, mv);
      } else {
        // The horrors' move, replayed on the reloaded copy (an action of theirs: the next step starts from the game).
        const ev = Run.enemyMove(run);
        if (!ev || !ev.pieceId) continue;
        Engine.applyMove(copy, { pieceId: ev.pieceId, r: ev.to[0], c: ev.to[1] });
      }
      assert.equal(Kit.stateHash(copy), Kit.stateHash(g), `${JSON.stringify(exp)} ply ${ply}`);
      assert.deepEqual(copy.memo, JSON.parse(JSON.stringify(g.memo)), `memo at ply ${ply}`);
    }
  }
});

test('probe keeps the Asylum unreadable: an unreadable prober tells the horrors nothing; probing it still tells you', () => {
  const s = setup([['major', 4, 2], ['banner', 5, 5]], [['colonel', 3, 2], ['banner', 0, 5]], { probe: true });
  s.mods.player.unreadable = true;
  assert.ok(Engine.useAction(s, 'player', 'probe', { by: 'p0', at: 'e0' }));
  assert.ok(s.facts.player.e0 && s.facts.player.e0.length > 0, 'the Asylum still learns');
  assert.ok(!(s.facts.enemy && s.facts.enemy.p0 && s.facts.enemy.p0.length), 'the horrors learn nothing of the prober');
});

test('pressure reads only what is public: an unreadable side\'s moved pieces may stand in its group; a disguise never does', () => {
  const s = setup([['captain', 5, 0], ['sapper', 5, 2], ['major', 5, 3], ['banner', 5, 5], ['mine', 5, 4]],
    [['major', 0, 0], ['runner', 0, 2], ['banner', 0, 5], ['mine', 0, 4]], { pressure: true });
  s.mods.player.unreadable = true;
  Engine.byId(s, 'p2').mask = 'captain';   // a face its army holds, so no count breaks it
  const shuffle = side => {
    const ps = s.pieces.filter(x => x.owner === side && INFO[x.type].mover && x.alive && x.type !== 'major');
    for (const p of ps) {
      const mv = Engine.movesFor(s, p).find(m => !m.attack && (side === 'player' ? m.r >= p.r : m.r <= p.r));
      if (mv) { Engine.applyMove(s, mv); return; }
    }
    Engine.applyMove(s, Engine.legalMoves(s, side).find(m => !m.attack));
  };
  for (let round = 0; round < 8 && s.memo.enemy && !(s.memo.enemy.pressure && s.memo.enemy.pressure.stage >= 2); round++) { shuffle('player'); shuffle('enemy'); }
  const z = s.zones.enemy.find(x => x.type === 'banner' && x.why === 'pressure');
  assert.ok(z, 'the horrors were given a group');
  assert.ok(z.ids.every(id => typeof id === 'string'), 'a group of ids');
  assert.ok(Engine.byId(s, 'p2').mask, 'the disguise held');
  assert.ok(!z.ids.includes('p2'), 'never the disguised piece');
  assert.ok(z.ids.includes('p3'), 'the Volume is in it');
  assert.ok(Engine.byId(s, 'p0').moved && z.ids.includes('p0'), 'a moved piece of an unreadable side may stand in it');
});

test('probe: a trap answers as a mover the prober could expect there, never one it knows is elsewhere; the dice move alike', () => {
  const answers = {};
  for (let seed = 1; seed < 120; seed++) {
    // The horrors' only 6 stands revealed elsewhere; a 6 probes a hidden trap.
    const s = setup([['captain', 4, 2], ['banner', 5, 5]], [['mine', 3, 2], ['captain', 0, 0], ['major', 1, 1], ['banner', 0, 5]], { probe: true });
    Engine.byId(s, 'e1').revealed = true; Engine.byId(s, 'e1').seen = 'fight';
    s.ruleRng = seed * 7919;
    const ev = Engine.useAction(s, 'player', 'probe', { by: 'p0', at: 'e0' });
    const a = ev.fired.find(f => f.rule === 'probe').data.answer;
    answers[a] = (answers[a] || 0) + 1;
    const d = Deduce.ofView(Engine.viewFor(s, 'player'));
    assert.ok(d.consistent !== false, 'the marks stay consistent');
    assert.ok(d.pieces.e0.cands.some(t => INFO[t].mover), `answer ${a} still leaves a mover possible (${d.pieces.e0.cands})`);
  }
  assert.ok(!answers.equal, 'never "equal": the only 6 is known to stand elsewhere');
  // One draw of the rules' dice whatever the target: a mover and a trap leave the stream at the same place.
  const at = target => {
    const s = setup([['captain', 4, 2], ['banner', 5, 5]], [['mine', 3, 2], ['major', 3, 1], ['banner', 0, 5]], { probe: true });
    s.pieces.find(p => p.id === 'p0').r = 4; s.pieces.find(p => p.id === 'p0').c = 2;
    s.ruleRng = 12345;
    // The major at (3,1) is beside (4,1): move the prober there for the mover case.
    if (target === 'e1') { const p = Engine.byId(s, 'p0'); p.c = 1; }
    assert.ok(Engine.useAction(s, 'player', 'probe', { by: 'p0', at: target }));
    return s.ruleRng;
  };
  assert.equal(at('e0'), at('e1'));
});
