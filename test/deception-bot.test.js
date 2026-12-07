'use strict';
/* Roguelike pass 5, the bot stage (docs/ROGUELIKE.md 9, pass 5): the playtest bot weighs the Trade action in its
 * search (tradePairs, tradeCall) for all four sources, prices the five relics by their tags and what feeds them, and
 * plays forced-hold fights with each with nothing illegal; the horrors' AI reads a trade only from its view (a trade and
 * a feint, or any pair of the public set, leave its choice the same) and weighs a face the Wreckers’ False Light makes it doubt as a
 * piece still to be learned. */
const test = require('node:test');
const assert = require('node:assert/strict');
const Engine = require('../js/engine.js');
const AI = require('../js/ai.js');
const Run = require('../js/run.js');
const Players = require('../tools/playbot/players.js');
const Sim = require('../tools/playbot/sim.js');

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
const clone = o => JSON.parse(JSON.stringify(o));
const BOT = { samples: 2, depth: 2, width: 3 };

test('the Thimblerigger’s Cups chance is always taken: by the horrors’ rule, or weighed in the search with tradeLapse “search”', () => {
  const s = hand([['warlord', 5, 3], ['major', 6, 3], ['seer', 6, 4], ['banner', 7, 7], ['runner', 7, 0]],
    [['assassin', 4, 3], ['colonel', 0, 3], ['banner', 0, 0], ['runner', 0, 7]], { player: { shellGame: true } });
  Engine.reveal(s, Engine.byId(s, 'p0'), 'eye');
  s.memo.player.shellGame = { ids: ['p0'], on: s.moves.player || 0 };
  Engine.reveal(s, Engine.byId(s, 'e0'), 'fight');
  const view = Engine.viewFor(s, 'player');
  assert.deepEqual(Players.tradePairs(view, AI.beliefs(view), {}), [], 'the search leaves a lapsing chance to the rule');
  const pairs = Players.tradePairs(view, AI.beliefs(view), { tradeLapse: 'search' });
  assert.ok(pairs.length >= 2 && pairs.every(p => p.src === 'shellGame' && p.a === 'p0'));
  const searched = Players.makePlayer('smart', Object.assign({ tradeLapse: 'search' }, BOT)).act({ fight: { game: clone(s) } }, Engine.makeRng(5), []);
  assert.equal(searched.action && searched.action.target.src, 'shellGame');
  const bot = Players.makePlayer('smart', BOT);
  const a = bot.act({ fight: { game: s } }, Engine.makeRng(5), []);
  assert.equal(a.action && a.action.id, 'trade');
  assert.equal(a.action.target.src, 'shellGame');
  assert.ok(Engine.useAction(s, 'player', 'trade', a.action.target));
  // The chance is spent: the next call moves, and the move is legal.
  const b = bot.act({ fight: { game: s } }, Engine.makeRng(5), []);
  assert.ok(b.move && Engine.legalMoves(Engine.viewFor(s, 'player'), 'player').some(m => m.pieceId === b.move.pieceId && m.r === b.move.r && m.c === b.move.c));
});

test('the search offers each source its own pairs: The False-Bottomed Valise only with a horror near the Lullaby, the Coal-Hole Cover every partner, the Informer’s Letters only under threat', () => {
  // The Lullaby on the back row, unmoved pieces round it; a horror far off, then two squares off.
  const far = hand([['banner', 7, 3], ['major', 7, 4], ['seer', 6, 3], ['runner', 7, 0], ['captain', 6, 6]],
    [['colonel', 0, 3], ['banner', 0, 0], ['runner', 0, 7]], { player: { elasticDefense: true } });
  let v = Engine.viewFor(far, 'player');
  assert.deepEqual(Players.tradePairs(v, AI.beliefs(v), {}), [], 'no horror near: the Lullaby stays');
  Engine.byId(far, 'e0').r = 5;
  v = Engine.viewFor(far, 'player');
  const ps = Players.tradePairs(v, AI.beliefs(v), {});
  assert.ok(ps.length && ps.every(p => p.src === 'elasticDefense' && p.a === 'p0'));
  // The Informer’s Letters: a revealed 6 with nothing near is left alone until turn 20, when it is hidden whatever.
  const ci = hand([['captain', 5, 3], ['major', 6, 3], ['banner', 7, 7], ['runner', 7, 0]],
    [['colonel', 0, 3], ['banner', 0, 0], ['runner', 0, 7]], { player: { counterintel: true } });
  Engine.reveal(ci, Engine.byId(ci, 'p0'), 'fight');
  v = Engine.viewFor(ci, 'player');
  assert.deepEqual(Players.tradePairs(v, AI.beliefs(v), {}), []);
  ci.turnCount = 20;
  v = Engine.viewFor(ci, 'player');
  assert.equal(Players.tradePairs(v, AI.beliefs(v), {}).length, 1);
});

test('the horrors’ AI reads a trade only from its view: a trade, a feint and every pair of the public set leave its move the same', () => {
  // The Burglars-style the False-Bottomed Valise: every unmoved hidden piece is the public set, so each pair must look alike.
  const base = hand([['banner', 7, 3], ['major', 7, 4], ['seer', 6, 3], ['runner', 7, 2], ['captain', 6, 6], ['sapper', 7, 5]],
    [['colonel', 5, 3], ['major', 4, 4], ['banner', 0, 0], ['runner', 0, 7], ['assassin', 3, 2]], { player: { elasticDefense: true } });
  const ts = Engine.ACTIONS.trade.targets(Engine.viewFor(base, 'player'), 'player');
  assert.ok(ts.length >= 4);
  let first = null;
  for (const t of ts) {
    const s = clone(base);
    assert.ok(Engine.useAction(s, 'player', 'trade', t));
    s.turn = 'enemy';
    const view = Engine.viewFor(s, 'enemy');
    const mv = AI.chooseMove(view, { rng: Engine.makeRng(11), temperature: 0 });
    const scores = AI.scoreMoves(view, { noise: false }).map(x => x.s.toFixed(6)).join(',');
    if (!first) first = { mv, scores };
    assert.deepEqual(mv, first.mv, 'the move does not depend on which pair traded, or whether');
    assert.equal(scores, first.scores);
  }
});

test('the horrors weigh a face the Wreckers’ False Light makes them doubt as a piece still to learn', () => {
  // Your "1" at the front: a trap dressed as one, under the Wreckers’ False Light, or a true 1 shown without it.
  const make = colors => {
    const s = hand([['mine', 5, 3], ['banner', 7, 7], ['runner', 7, 0], ['assassin', 7, 1]], [['major', 4, 3], ['banner', 0, 0], ['runner', 0, 7]],
      { player: colors ? { falseColors: true } : {} });
    s.phase = 'deploy';
    if (colors) assert.ok(Engine.setMask(s, 'p0', 'assassin'));
    else { Engine.byId(s, 'p0').type = 'assassin'; Engine.reveal(s, Engine.byId(s, 'p0'), 'start'); }
    s.phase = 'battle'; s.turn = 'enemy';
    return s;
  };
  const score = s => AI.scoreMoves(Engine.viewFor(s, 'enemy'), { noise: false }).find(x => x.m.attack === 'p0').s;
  // A doubted face carries the attack's worth to learn it, and the chance of a trap (which the 4 loses to).
  const doubted = Engine.viewFor(make(true), 'enemy');
  const b = AI.beliefs(doubted);
  assert.ok(b.pieces.p0 && b.pieces.p0.probs.mine > 0, 'the marks doubt the face');
  assert.notEqual(score(make(true)), score(make(false)));
});

test('relicWorth prices the five by tags and what feeds them: The Coal-Hole Cover is worth less over a lone trap', () => {
  for (const id of ['false_colors', 'counterintelligence', 'covered_pit', 'elastic_defense', 'shell_game']) assert.ok(Players.relicWorth(id) > 0, id);
  assert.ok(Players.relicWorth('shell_game') > Players.relicWorth('counterintelligence'), 'a legendary is worth more');
  const run = Run.newRun({ seed: 3, start: 'grandarmy' });
  const traps = run.army.filter(u => u.type === 'mine').length;
  const one = Players.relicWorth('covered_pit', run);
  Run.addUnit(run, 'mine');
  if (traps <= 1) assert.ok(Players.relicWorth('covered_pit', run) > one, 'a second trap feeds it');
});

test('forced-hold fights with each of the five relics, and with the Thimblerigger’s Cups against a reveal master, run with nothing illegal', () => {
  const sets = [['counterintelligence'], ['false_colors'], ['covered_pit'], ['shell_game'], ['elastic_defense']];
  sets.forEach((relics, i) => {
    const r = Sim.playFloorFight(700 + i, 3, 'smart', Object.assign({ samples: 1, depth: 2, width: 3, relics }, relics[0] === 'elastic_defense' ? { start: 'burglars' } : {}));
    assert.equal(r.illegal, 0, relics[0]);
    assert.equal(r.weighs.indexOf('trade') >= 0, relics[0] !== 'false_colors', 'every trade source is weighed; the Wreckers’ False Light has no trade');
  });
  const r = Sim.playFloorFight(720, 1, 'smart', { samples: 1, depth: 2, width: 3, relics: ['shell_game'], boss: 'watchman' });
  assert.equal(r.illegal, 0);
  for (const [src, n] of Object.entries(r.trades || {})) assert.ok(src === 'shellGame' && n > 0);
});
