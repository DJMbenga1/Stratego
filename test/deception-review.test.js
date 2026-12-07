'use strict';
/* Roguelike pass 5, review fixes: a trade between Forward!'s two moves (never onto a piece that moved this turn or one
 * the armed move's lock names, never one that leaves the armed move nothing), the engine's lapse of an armed move an
 * action leaves with nothing to do, the Thimblerigger’s Cups’ chance kept while a reveal readies the next, the horrors' and the
 * bot's trades kept off squares an Eye watches, the Wreckers’ False Light’s draw-back report, the trade hints' reach, and the text
 * (How to play's counted uses, the README's relic totals). */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const Engine = require('../js/engine.js');
const AI = require('../js/ai.js');
const C = require('../js/content.js');

function hand(player, enemy, mods, army) {
  const s = Engine.createGame('battle');
  s.pieces = [];
  const mk = (id, owner, [type, r, c]) => ({ id, owner, type, r, c, alive: true, revealed: false, seen: null, mask: null, moved: false, movedFar: false,
    far: 0, steps: 0, lastFrom: null, quirks: [], moveOnce: 0, kills: 0, unit: null, withdraws: 0, withdrawFrom: [] });
  player.forEach((x, i) => s.pieces.push(mk('p' + i, 'player', x)));
  enemy.forEach((x, i) => s.pieces.push(mk('e' + i, 'enemy', x)));
  const count = side => { const a = {}; for (const p of s.pieces) if (p.owner === side) a[p.type] = (a[p.type] || 0) + 1; return a; };
  s.armies = army || { player: count('player'), enemy: count('enemy') };
  Object.assign(s.mods.player, (mods && mods.player) || {});
  Object.assign(s.mods.enemy, (mods && mods.enemy) || {});
  s.phase = 'battle'; s.turn = 'player';
  Engine.fillUses(s);
  return s;
}
const targets = (s, side) => Engine.ACTIONS.trade.targets(Engine.viewFor(s, side), side);
const show = ts => ts.map(t => `${t.src}:${t.a}-${t.b}:${t.swap}`);
const showP = (s, id) => { const p = Engine.byId(s, id); p.revealed = true; p.seen = 'fight'; p.moved = true; };

test('a trade between Forward!’s two moves never leaves the armed move nothing to do (the False-Bottomed Valise, the Coal-Hole Cover)', () => {
  // The Lullaby p0 is boxed in at (7,0); the major p1 beside it has one open square; the captain p2 moves first.
  const s = hand([['banner', 7, 0], ['major', 7, 1], ['captain', 5, 3], ['mine', 6, 0], ['mine', 7, 2], ['mine', 6, 2]],
    [['major', 0, 3], ['banner', 0, 0], ['runner', 0, 4], ['seer', 1, 1]], { player: { elasticDefense: true, forward: 1 } });
  assert.ok(Engine.useAction(s, 'player', 'forward', null));
  Engine.applyMove(s, { pieceId: 'p2', r: 5, c: 4 });
  assert.deepEqual(s.extra.player.lock, { not: ['p2'] });
  assert.deepEqual(show(targets(s, 'player')).filter(x => x.endsWith('true')), [], 'the swap that boxes the major in is not offered');
  assert.equal(Engine.useAction(s, 'player', 'trade', Engine.tradeTarget('elasticDefense', 'p0', 'p1', true)), null);
  assert.deepEqual(Engine.legalMoves(s, 'player').map(m => m.pieceId), ['p1']);
  // Before any move (Forward! primed, nothing armed) the same swap is offered: the captain may still move.
  const t = hand([['banner', 7, 0], ['major', 7, 1], ['captain', 5, 3], ['mine', 6, 0], ['mine', 7, 2], ['mine', 6, 2]],
    [['major', 0, 3], ['banner', 0, 0], ['runner', 0, 4], ['seer', 1, 1]], { player: { elasticDefense: true, forward: 1 } });
  assert.ok(Engine.useAction(t, 'player', 'forward', null));
  assert.ok(show(targets(t, 'player')).includes('elasticDefense:p0-p1:true'));

  // The Coal-Hole Cover: the trap p0 took the attacker; the only other free piece is the major p2 beside it.
  const c = hand([['mine', 7, 3], ['mine', 7, 2], ['major', 7, 4], ['captain', 5, 3], ['banner', 7, 0], ['mine', 6, 0], ['mine', 6, 1], ['mine', 6, 2], ['mine', 6, 5], ['mine', 7, 5], ['mine', 6, 6]],
    [['major', 6, 3], ['banner', 0, 0], ['mine', 0, 7], ['runner', 0, 4], ['seer', 1, 1]], { player: { coveredPit: true, forward: 1 } });
  showP(c, 'p3');
  c.turn = 'enemy';
  assert.equal(Engine.applyMove(c, { pieceId: 'e0', r: 7, c: 3 }).attack.result, 'defender');
  assert.ok(Engine.useAction(c, 'player', 'forward', null));
  Engine.applyMove(c, { pieceId: 'p3', r: 6, c: 3 });
  assert.deepEqual(show(targets(c, 'player')).filter(x => x.endsWith('true')), []);
  assert.deepEqual(Engine.legalMoves(c, 'player').map(m => m.pieceId), ['p2']);
});

test('an action that leaves the armed move nothing its lock allows lets it lapse, and the turn passes (a Raise onto the only open square)', () => {
  // The rows 6 and 7 are full but (6,1); the major p1 can only step there. A fallen trap p9 rises into it.
  const P = [['banner', 7, 0], ['major', 7, 1], ['captain', 5, 3], ['mine', 6, 0], ['mine', 7, 2], ['mine', 6, 2], ['mine', 6, 3], ['mine', 6, 4], ['mine', 6, 5], ['mine', 6, 6], ['mine', 6, 7],
    ['mine', 7, 3], ['mine', 7, 4], ['mine', 7, 5], ['mine', 7, 6], ['mine', 7, 7], ['mine', 3, 0]];
  const s = hand(P, [['major', 0, 3], ['banner', 0, 0], ['runner', 0, 4], ['seer', 1, 1]], { player: { forward: 1, raise: 1 } });
  const dead = Engine.byId(s, 'p16'); dead.alive = false;
  Engine.fillUses(s);
  assert.ok(Engine.useAction(s, 'player', 'forward', null));
  Engine.applyMove(s, { pieceId: 'p2', r: 4, c: 3 });
  assert.equal(s.turn, 'player');
  assert.deepEqual(Engine.legalMoves(s, 'player').map(m => m.pieceId + '>' + m.r + ',' + m.c), ['p1>6,1']);
  const ev = Engine.useAction(s, 'player', 'raise', 'p16');
  assert.ok(ev);
  assert.ok(Engine.byId(s, 'p16').alive);
  assert.equal(ev.lapsed, true);
  assert.equal(s.phase, 'battle');
  assert.equal(s.turn, 'enemy', 'the turn passed instead of locking up');
  assert.equal(s.extra.player, null);
  assert.equal(s.moves.player, 1);
});

test('between Forward!’s two moves a trade never touches the piece that moved, nor one the armed lock names', () => {
  const s = hand([['warlord', 5, 3], ['major', 5, 4], ['colonel', 6, 3], ['banner', 7, 0], ['seer', 7, 6]],
    [['major', 0, 3], ['banner', 0, 0], ['runner', 0, 7]], { player: { counterintel: true, forward: 1 } });
  showP(s, 'p0');
  assert.ok(show(targets(s, 'player')).includes('counterintel:p0-p1:true'), 'before the first move the warlord may trade');
  assert.ok(Engine.useAction(s, 'player', 'forward', null));
  Engine.applyMove(s, { pieceId: 'p0', r: 4, c: 3 });
  assert.deepEqual(s.extra.player.lock, { not: ['p0'] });
  assert.deepEqual(targets(s, 'player').filter(t => t.a === 'p0' || t.b === 'p0'), [], 'neither the trade nor its feint');
  assert.equal(Engine.useAction(s, 'player', 'trade', Engine.tradeTarget('counterintel', 'p0', 'p1', true)), null);
  assert.equal(Engine.byId(s, 'p1').type, 'major');
  // The Fallen Officer’s Sword’s second move is locked to its avenger: the avenger is never traded while it is armed.
  const v = hand([['captain', 5, 3], ['major', 6, 3], ['colonel', 6, 4], ['banner', 7, 0], ['seer', 7, 6]],
    [['major', 0, 3], ['banner', 0, 0], ['runner', 0, 7]], { player: { counterintel: true } });
  showP(v, 'p0');
  v.extra.player = { armed: true, lock: { only: 'p0' }, src: 'vengeance' };
  assert.deepEqual(targets(v, 'player').filter(t => t.a === 'p0' || t.b === 'p0'), []);
  v.extra.player = null;
  assert.ok(targets(v, 'player').some(t => t.a === 'p0'));
});

test('The Thimblerigger’s Cups: a reveal in the holder’s own turn readies the next turn and keeps this turn’s chance', () => {
  const s = hand([['warlord', 6, 3], ['major', 7, 3], ['banner', 7, 0], ['runner', 5, 6], ['seer', 7, 7], ['colonel', 5, 7]], [['major', 0, 3], ['banner', 0, 0], ['runner', 0, 7]], { player: { shellGame: true, forward: 1 } });
  s.eyes = [[3, 6]];
  s.memo.player.shellGame = { ids: ['p0'], on: 0 };
  const p0 = Engine.byId(s, 'p0'); p0.revealed = true; p0.seen = 'start';
  assert.ok(Engine.useAction(s, 'player', 'forward', null));
  const ev = Engine.applyMove(s, { pieceId: 'p3', r: 4, c: 6 });
  assert.deepEqual(ev.eyeSeen, ['p3']);
  assert.deepEqual(s.memo.player.shellGame, { ids: ['p0'], on: 0, later: { ids: ['p3'], on: 1 } });
  assert.deepEqual(show(targets(s, 'player')).filter(x => x.endsWith('true')), ['shellGame:p0-p1:true'], 'the live chance is still offered');
  // Using it leaves the next turn's chance.
  const u = JSON.parse(JSON.stringify(s));
  assert.ok(Engine.useAction(u, 'player', 'trade', Engine.tradeTarget('shellGame', 'p0', 'p1', true)));
  assert.deepEqual(u.memo.player.shellGame, { ids: ['p3'], on: 1 });
  // Unused, it lapses with the turn and the next one takes its place.
  Engine.applyMove(s, { pieceId: 'p4', r: 6, c: 7 });
  assert.equal(s.turn, 'enemy');
  assert.deepEqual(s.memo.player.shellGame, { ids: ['p3'], on: 1 });
  Engine.applyMove(s, { pieceId: 'e2', r: 1, c: 7 });
  assert.equal(s.turn, 'player');
  assert.ok(targets(s, 'player').some(t => t.src === 'shellGame' && t.a === 'p3' && t.b === 'p5'));
  assert.ok(!targets(s, 'player').some(t => t.a === 'p0'));
});

test('the horrors’ trade rule (and the bot’s) never trades onto a square an open Eye watches', () => {
  const mk = mirror => {
    const s = hand([['captain', 5, 3], ['major', 6, 3], ['colonel', 6, 4], ['banner', 7, 0], ['runner', 7, 7]],
      [['major', 0, 3], ['banner', 0, 0], ['runner', 0, 4], ['seer', 1, 1]], { player: { shellGame: true, mirror } });
    s.eyes = [[4, 3]];
    s.turn = 'enemy';
    Engine.applyMove(s, { pieceId: 'e2', r: 1, c: 4 });
    return s;
  };
  const s = mk(false);
  assert.ok(Engine.byId(s, 'p0').revealed, 'the Eye showed the captain');
  assert.ok(targets(s, 'player').some(t => t.src === 'shellGame' && t.a === 'p0'), 'the rule still offers it');
  assert.equal(AI.eyeWatched(Engine.viewFor(s, 'player'), 'player', 5, 3), true);
  assert.equal(AI.eyeWatched(Engine.viewFor(s, 'player'), 'enemy', 5, 3), false, 'Eyes watch the player’s side only');
  for (const rng of [() => 0.9, () => 0.1]) assert.equal(AI.chooseTrade(Engine.viewFor(s, 'player'), { rng }), null);
  // With the Hand Mirror the Eye is shut: no captain shown, nothing to hide (and the square is not watched).
  const m = mk(true);
  assert.equal(AI.eyeWatched(Engine.viewFor(m, 'player'), 'player', 5, 3), false);
  // Away from the Eye the same chance is taken.
  const f = hand([['captain', 5, 3], ['major', 6, 3], ['colonel', 6, 4], ['banner', 7, 0], ['runner', 7, 7]],
    [['major', 0, 3], ['banner', 0, 0], ['runner', 0, 4], ['seer', 1, 1]], { player: { shellGame: true } });
  showP(f, 'p0');
  f.memo.player.shellGame = { ids: ['p0'], on: 0 };
  const a = AI.chooseTrade(Engine.viewFor(f, 'player'), { rng: () => 0.9 });
  assert.equal(a && a.target.src, 'shellGame');
});

test('The Wreckers’ False Light: an attacker that draws back from a dressed trap is reported as drawing back, and the trap stands', () => {
  const s = hand([['mine', 5, 3], ['banner', 7, 7], ['runner', 7, 0]], [['seer', 4, 3], ['banner', 0, 0], ['runner', 0, 7]], { player: { falseColors: true } },
    { player: { mine: 1, banner: 1, runner: 1, assassin: 1 }, enemy: { seer: 1, banner: 1, runner: 1 } });
  Engine.byId(s, 'p0').mask = 'assassin';
  const e = Engine.byId(s, 'e0');
  e.withdrawFrom = Engine.withdrawSources(s, e); e.withdraws = e.withdrawFrom.length;
  assert.equal(e.withdraws, 1, 'a Listener’s own draw-back');
  s.turn = 'enemy';
  const ev = Engine.applyMove(s, { pieceId: 'e0', r: 5, c: 3 });
  assert.equal(ev.attack.result, 'withdrew');
  assert.ok(Engine.byId(s, 'p0').alive && Engine.byId(s, 'e0').alive);
  const f = ev.fired.filter(x => x.rule === 'falseColors');
  assert.equal(f.length, 1);
  assert.deepEqual(f[0].data, { kind: 'falseColors', face: 'assassin', att: 'seer', held: false, drew: true });
  C.setParty('grandarmy');
  const mine = C.firedText(f[0], 'player', s), theirs = C.firedText(f[0], 'enemy', s);
  assert.equal(mine, `The Wreckers’ False Light: the ${C.short('enemy', 'seer')} draws back from your trap dressed as a ${C.short('player', 'assassin')}. The trap stands.`);
  assert.equal(theirs, `The Wreckers’ False Light: their ${C.short('player', 'assassin')} is a trap; your ${C.short('enemy', 'seer')} draws back from it, and the trap stands.`);
  for (const t of [mine, theirs]) assert.ok(!/clears/.test(t));
});

test('each trade hint names the reach its source offers (beside it, or within two squares)', () => {
  // For each source: a piece a and partners at one and at two squares (unmoved, hidden, movers).
  const cases = {
    counterintel: { P: [['captain', 5, 3], ['major', 5, 4], ['colonel', 5, 5], ['banner', 7, 0], ['runner', 7, 7]], mods: { counterintel: true }, prep: s => showP(s, 'p0') },
    shellGame: { P: [['captain', 5, 3], ['major', 5, 4], ['colonel', 5, 5], ['banner', 7, 0], ['runner', 7, 7]], mods: { shellGame: true },
      prep: s => { showP(s, 'p0'); s.memo.player.shellGame = { ids: ['p0'], on: 0 }; } },
    coveredPit: { P: [['mine', 5, 3], ['major', 5, 4], ['colonel', 5, 5], ['banner', 7, 0], ['runner', 7, 7]], mods: { coveredPit: true },
      prep: s => { s.memo.player.coveredPit = { id: 'p0', on: 0 }; } },
    elasticDefense: { P: [['banner', 5, 3], ['major', 5, 4], ['colonel', 5, 5], ['runner', 7, 7]], mods: { elasticDefense: true }, prep: () => {} },
  };
  assert.deepEqual(Object.keys(cases).sort(), Engine.TRADES.filter(t => t.action !== 'rite').map(t => t.id).sort(), 'every trade source is checked');
  for (const [src, k] of Object.entries(cases)) {
    const s = hand(k.P, [['major', 0, 3], ['banner', 0, 0], ['runner', 0, 7]], { player: k.mods });
    k.prep(s);
    const ts = targets(s, 'player').filter(t => t.src === src);
    assert.ok(ts.length, src);
    const reach = Math.max(...ts.map(t => { const a = Engine.byId(s, t.a), b = Engine.byId(s, t.b); return Math.abs(a.r - b.r) + Math.abs(a.c - b.c); }));
    const hint = C.TRADE_HINT[src].b;
    assert.equal(/beside it/.test(hint), reach === 1, `${src}: ${hint} (reach ${reach})`);
    assert.equal(/within two squares/.test(hint), reach === 2, `${src}: ${hint} (reach ${reach})`);
    assert.ok(/no trap/.test(hint), `${src}: the partner is never a trap`);
  }
});

test('How to play and the README count the relics truly: the counted trades are named, and the totals match the content', () => {
  const ui = fs.readFileSync(path.join(__dirname, '..', 'js', 'ui.js'), 'utf8');
  assert.ok(!/no relic counts its uses/.test(ui));
  const cap = ui.slice(ui.indexOf('<b>No caps.</b>'), ui.indexOf('</li>', ui.indexOf('<b>No caps.</b>')));
  for (const n of ['Forward!', 'Sleight', 'Raise', 'Informer’s Letters', 'Coal-Hole Cover', 'False-Bottomed Valise', 'Thimblerigger’s Cups']) assert.ok(cap.includes(n), n);
  const R = Object.values(C.RELICS), by = {};
  for (const r of R) by[r.rarity] = (by[r.rarity] || 0) + 1;
  const cards = (by.common || 0) + (by.uncommon || 0) + (by.rare || 0) + (by.legendary || 0);
  const readme = fs.readFileSync(path.join(__dirname, '..', 'README.md'), 'utf8');
  const line = `${R.length} relics in Wrenhaven's world: the Plaster Mask you start with (disguises), ${cards} rules dealt as cards (${by.common} common, ${by.uncommon} uncommon, ${by.rare} rare and ${by.legendary} legendary`;
  assert.ok(readme.includes(line), line);
});
